/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2022- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as
    published by the Free Software Foundation, either version 3 of the
    License, or (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU Affero General Public License for more details.

    You should have received a copy of the GNU Affero General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

export interface IncomingKeyObject {
  keynum: number
  keyE2E: CryptoKey
  keyRec: CryptoKey
  exptime: number
}

export interface KeyInfo {
  e2e: CryptoKey
  rec: CryptoKey
  exptime: number
}

const KEY_EXPIRY_GRACE_SECONDS = 120

export class KeyStore {
  private static instance: KeyStore | null = null
  private keys: Map<number, KeyInfo>
  private keysprom: Map<number, PromiseWithResolvers<KeyInfo>>
  private curkeyid: Promise<number>
  private curkeyidDeferred?: PromiseWithResolvers<number>

  constructor() {
    this.keys = new Map()
    this.keysprom = new Map()
    const deferred = Promise.withResolvers<number>()
    deferred.promise.catch(() => {})
    this.curkeyid = deferred.promise
    this.curkeyidDeferred = deferred
  }

  static getKeyStore(): KeyStore {
    if (!KeyStore.instance) KeyStore.instance = new KeyStore()
    return KeyStore.instance
  }

  private withTimeout<Value>(
    promise: Promise<Value>,
    timeoutMs: number | undefined,
    message: string
  ): Promise<Value> {
    if (timeoutMs === undefined || timeoutMs <= 0) {
      return promise
    }
    const {
      promise: timedPromise,
      resolve,
      reject
    } = Promise.withResolvers<Value>()
    const timer = setTimeout(() => {
      reject(new Error(message))
    }, timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      }
    )
    return timedPromise
  }

  reset(): void {
    this.keys.clear()
    for (const [wkeyid, pending] of this.keysprom) {
      this.keysprom.delete(wkeyid)
      pending.reject(new Error('KeyStore reset'))
    }
    if (this.curkeyidDeferred) {
      this.curkeyidDeferred.reject(new Error('KeyStore reset'))
      delete this.curkeyidDeferred
    }
    const deferred = Promise.withResolvers<number>()
    deferred.promise.catch(() => {})
    this.curkeyid = deferred.promise
    this.curkeyidDeferred = deferred
  }

  incomingKey(keyobj: IncomingKeyObject): void {
    const keyid = keyobj.keynum & 0xff
    const keyinfo: KeyInfo = {
      e2e: keyobj.keyE2E,
      rec: keyobj.keyRec,
      exptime: keyobj.exptime
    }
    this.keys.set(keyid, keyinfo)
    const pending = this.keysprom.get(keyid)
    if (pending) {
      this.keysprom.delete(keyid)
      pending.resolve(keyinfo)
    }
    // now we reject pending promises for other keyids
    for (const [wkeyid, otherPending] of this.keysprom) {
      this.keysprom.delete(wkeyid)
      otherPending.reject(
        new Error(
          'Decryption key not arrived. Other key arrived instead key ' +
            wkeyid +
            ' vs key ' +
            keyid
        )
      ) // should prevent blocking decrypter
    }
    if (this.curkeyidDeferred) {
      this.curkeyidDeferred.resolve(keyid)
      delete this.curkeyidDeferred
    }
    this.curkeyid = Promise.resolve(keyid)

    const now = Date.now() / 1000
    if (keyobj.exptime < now) {
      console.warn(
        `Received encryption key ${keyid} is already expired according to local clock (exptime=${keyobj.exptime}, now=${now}). Please check system time synchronization.`
      )
    }
    // purge expired keys after grace period, never deleting the just-inserted key
    for (const [kid, val] of this.keys) {
      if (kid !== keyid && val.exptime + KEY_EXPIRY_GRACE_SECONDS < now) {
        this.keys.delete(kid)
      }
    }
  }

  getCurKeyId(timeoutMs?: number): Promise<number> {
    return this.withTimeout(
      this.curkeyid,
      timeoutMs,
      'Timed out waiting for encryption key'
    )
  }

  async getKey(keynum: number, timeoutMs?: number): Promise<KeyInfo> {
    const keyid = keynum & 0xff
    const keyinfo = this.keys.get(keyid)
    if (keyinfo) {
      return keyinfo
    }
    let keyprom = this.keysprom.get(keyid)
    if (!keyprom) {
      keyprom = Promise.withResolvers<KeyInfo>()
      this.keysprom.set(keyid, keyprom)
    }
    return this.withTimeout(
      keyprom.promise,
      timeoutMs,
      `Timed out waiting for encryption key ${keyid}`
    )
  }
}
