/**
 * Web Push (VAPID) settings shared by the browser subscription code and the push API route.
 * The public key is meant to be shipped to browsers; the private key stays in the
 * `privateKey` environment variable and is only read on the server.
 */
export const VAPID_PUBLIC_KEY =
  'BOMUIpS630D3TRohP_I7s_rkczUq6f1n3w9QGhFa1o-CqMXcOFFbtc9T0wencpr3D4xITbc8AmkEa7gTe4gcNSQ'

export const VAPID_SUBJECT = 'mailto:viriatobotega@gmail.com'
