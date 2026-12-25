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

export class KeyStore {
  private static instance: KeyStore | null = null
  private keys: Map<number, KeyInfo>
  private keysprom: Map<number, PromiseWithResolvers<KeyInfo>>
  private curkeyid: Promise<number>
  private curkeyidres?: (value: number) => void

  constructor() {
    this.keys = new Map()
    this.keysprom = new Map()
    const { promise, resolve } = Promise.withResolvers<number>()
    this.curkeyid = promise
    this.curkeyidres = resolve
  }

  static getKeyStore(): KeyStore {
    if (!KeyStore.instance) KeyStore.instance = new KeyStore()
    return KeyStore.instance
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
      otherPending.reject(
        new Error(
          'Decryption key not arrived. Other key arrived instead key ' +
            wkeyid +
            ' vs key ' +
            keyid
        )
      ) // should prevent blocking decrypter
      this.keysprom.delete(wkeyid)
    }
    if (this.curkeyidres) {
      this.curkeyidres(keyid)
      delete this.curkeyidres
    }
    this.curkeyid = Promise.resolve(keyid)

    const now = Date.now() / 1000
    // we also purge expired keys
    for (const [kid, val] of this.keys) {
      if (val.exptime < now) this.keys.delete(kid)
    }
  }

  getCurKeyId(): Promise<number> {
    return this.curkeyid
  }

  async getKey(keynum: number): Promise<KeyInfo> {
    let keyinfo = this.keys.get(keynum)
    if (!keyinfo) {
      let keyprom = this.keysprom.get(keynum)
      if (!keyprom) {
        keyprom = Promise.withResolvers<KeyInfo>()
        this.keysprom.set(keynum, keyprom)
      }
      keyinfo = await keyprom.promise
    }
    return keyinfo
  }
}
