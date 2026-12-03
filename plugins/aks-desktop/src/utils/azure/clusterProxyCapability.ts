// Copyright (c) Microsoft Corporation.
// Licensed under the Apache 2.0.

/**
 * Accesses the private cluster-proxy function that Headlamp injects only while executing the
 * trusted AKS Desktop plugin. Browser deployments and untrusted plugins receive no capability.
 */

/** Result returned by the injected desktop proxy capability. */
export interface ClusterProxyCapabilityResult {
  success: boolean;
  error?: string;
}

/** Private capability injected by Headlamp while executing AKS Desktop. */
export type StartClusterProxyCapability = (target: {
  cluster: string;
  subscriptionId: string;
  resourceGroup: string;
}) => Promise<ClusterProxyCapabilityResult>;

/** Private capability for invalidating all desktop-owned cluster proxies. */
export type StopClusterProxiesCapability = () => Promise<ClusterProxyCapabilityResult>;

declare const startClusterProxy: StartClusterProxyCapability | undefined;
declare const stopClusterProxies: StopClusterProxiesCapability | undefined;

/** Returns the private proxy capability injected by Headlamp's plugin loader. */
export function getStartClusterProxyCapability(): StartClusterProxyCapability | undefined {
  return typeof startClusterProxy === 'function' ? startClusterProxy : undefined;
}

/** Returns the private proxy invalidation capability injected by Headlamp. */
export function getStopClusterProxiesCapability(): StopClusterProxiesCapability | undefined {
  return typeof stopClusterProxies === 'function' ? stopClusterProxies : undefined;
}
