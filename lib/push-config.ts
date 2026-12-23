/**
 * Web Push (VAPID) settings shared by the browser subscription code and the push API route.
 * The public key is meant to be shipped to browsers; the private key stays in the
 * `privateKey` environment variable and is only read on the server.
 */
export const VAPID_PUBLIC_KEY =
  'BOvx-_SS5DuYDzNvtaneUyExQAS8c2t48cZBAkN7VNfph7lpKBQ64wlvobix54qvlJr9qjmJSOzDPYiXvO6zsRo'

export const VAPID_SUBJECT = 'mailto:jumafelix098@gmail.com'
