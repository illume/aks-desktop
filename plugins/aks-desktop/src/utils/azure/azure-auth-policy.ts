// Copyright (c) Microsoft Corporation.
// Licensed under the Apache 2.0.

const POLICY_KEY = 'aks-desktop:azure-auth-policy';
const POLICY_REVISION_KEY = 'aks-desktop:azure-auth-policy-revision';
const PROBE_KEY = 'aks-desktop:azure-auth-policy-probe';
const CLI_CREDENTIAL_OWNER_KEY = 'aks-desktop:azure-cli-credential-owner';
const CLI_ALLOWED = 'cli-allowed';
const CLI_BLOCKED = 'cli-blocked';

let blockedInMemory = false;
let explicitlyAllowedInMemory = false;
let explicitWriteFailed = false;
let allowedRevision: string | null | undefined;
let cliCredentialOwnerInMemory: AzureCliCredentialOwnership | undefined;

/** Describes who created the Azure CLI credentials currently authorized by the app. */
export type AzureCliCredentialOwner = 'app' | 'external';

export interface AzureCliCredentialIdentity {
  username?: string;
  tenantId: string;
  subscriptionId: string;
  environmentName: string;
}

export interface AzureCliCredentialOwnership {
  owner: AzureCliCredentialOwner;
  identity?: AzureCliCredentialIdentity;
}

function parseCliCredentialOwnership(
  value: string | null
): AzureCliCredentialOwnership | undefined {
  if (value === null) return undefined;
  try {
    const parsed = JSON.parse(value) as Partial<AzureCliCredentialOwnership>;
    if (!parsed || (parsed.owner !== 'app' && parsed.owner !== 'external')) return undefined;
    if (parsed.identity) {
      const identity = parsed.identity as Partial<AzureCliCredentialIdentity>;
      if (
        (identity.username !== undefined && typeof identity.username !== 'string') ||
        typeof identity.tenantId !== 'string' ||
        typeof identity.subscriptionId !== 'string' ||
        typeof identity.environmentName !== 'string'
      ) {
        return undefined;
      }
    }
    return parsed as AzureCliCredentialOwnership;
  } catch {
    return undefined;
  }
}

/**
 * Persist only the authentication policy, never credentials. Fresh installations
 * retain the historical CLI fallback, but unreadable or unwritable storage fails closed.
 */
export function isImplicitAzureCliBlocked(): boolean {
  if (blockedInMemory) return true;
  try {
    let policy = localStorage.getItem(POLICY_KEY);
    if (explicitWriteFailed && explicitlyAllowedInMemory) {
      if (localStorage.getItem(POLICY_REVISION_KEY) === allowedRevision) return false;
      explicitlyAllowedInMemory = false;
      explicitWriteFailed = false;
    }
    if (policy !== null && policy !== CLI_ALLOWED && policy !== CLI_BLOCKED) return true;
    // Never rewrite the policy while probing: another renderer may have blocked it.
    if (policy !== CLI_BLOCKED) {
      const probeKey = `${PROBE_KEY}:${crypto.randomUUID()}`;
      localStorage.setItem(probeKey, '1');
      if (localStorage.getItem(probeKey) !== '1') return true;
      localStorage.removeItem(probeKey);
      policy = localStorage.getItem(POLICY_KEY);
      if (policy !== null && policy !== CLI_ALLOWED && policy !== CLI_BLOCKED) return true;
    }
    return policy === CLI_BLOCKED;
  } catch {
    return !explicitlyAllowedInMemory;
  }
}

/** Blocks CLI reuse in memory and returns whether the policy was persisted. */
export function blockImplicitAzureCli(): boolean {
  blockedInMemory = true;
  explicitlyAllowedInMemory = false;
  explicitWriteFailed = false;
  try {
    localStorage.setItem(POLICY_KEY, CLI_BLOCKED);
    localStorage.setItem(POLICY_REVISION_KEY, crypto.randomUUID());
    if (localStorage.getItem(POLICY_KEY) === CLI_BLOCKED) return true;
  } catch {
    // Keep the in-memory block when storage is unavailable.
  }
  console.warn('Could not persist Azure sign-in policy; it may not survive an app reload.');
  return false;
}

/** Records an explicit choice to use Azure CLI after a successful CLI sign-in. */
export function allowImplicitAzureCli(): void {
  blockedInMemory = false;
  explicitlyAllowedInMemory = true;
  try {
    allowedRevision = localStorage.getItem(POLICY_REVISION_KEY);
    localStorage.setItem(POLICY_KEY, CLI_ALLOWED);
    explicitWriteFailed = false;
  } catch {
    explicitWriteFailed = true;
    console.warn('Could not persist Azure CLI sign-in policy; it may not survive an app reload.');
  }
}

/**
 * Records whether the app created the CLI credentials or the user explicitly
 * authorized an independently managed CLI session.
 *
 * @returns Whether the ownership marker was persisted.
 */
export function setAzureCliCredentialOwner(
  owner: AzureCliCredentialOwner,
  identity?: AzureCliCredentialIdentity
): boolean {
  const ownership = { owner, ...(identity ? { identity } : {}) };
  cliCredentialOwnerInMemory = ownership;
  const serialized = JSON.stringify(ownership);
  try {
    localStorage.setItem(CLI_CREDENTIAL_OWNER_KEY, serialized);
    if (localStorage.getItem(CLI_CREDENTIAL_OWNER_KEY) === serialized) return true;
  } catch {
    // Keep the in-memory marker so this process still performs safe cleanup.
  }
  console.warn(
    'Could not persist Azure CLI credential ownership; it may not survive an app reload.'
  );
  return false;
}

/** Returns the most recently authorized CLI credential owner. */
export function getAzureCliCredentialOwner(): AzureCliCredentialOwnership | undefined {
  try {
    const stored = localStorage.getItem(CLI_CREDENTIAL_OWNER_KEY);
    if (stored === null) {
      cliCredentialOwnerInMemory = undefined;
      return undefined;
    }
    const value = parseCliCredentialOwnership(stored);
    if (stored !== null && !value) {
      cliCredentialOwnerInMemory = undefined;
      return undefined;
    }
    if (value) cliCredentialOwnerInMemory = value;
  } catch {
    return cliCredentialOwnerInMemory;
  }
  return cliCredentialOwnerInMemory;
}

/** Clears the local ownership marker without deleting external CLI credentials. */
export function clearAzureCliCredentialOwner(): boolean {
  cliCredentialOwnerInMemory = undefined;
  try {
    localStorage.removeItem(CLI_CREDENTIAL_OWNER_KEY);
    return localStorage.getItem(CLI_CREDENTIAL_OWNER_KEY) === null;
  } catch {
    console.warn('Could not persist Azure CLI credential ownership cleanup.');
    return false;
  }
}
