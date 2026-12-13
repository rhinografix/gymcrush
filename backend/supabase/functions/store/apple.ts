// Verifies Apple-signed JWS (StoreKit 2 transactions, App Store Server Notifications V2).
// The x5c chain must end in Apple Root CA - G3 (pinned in root.ts), each certificate must
// be signed by the next, the leaf and intermediate must carry Apple's App Store receipt
// OIDs, and the JWS signature must verify against the leaf key.
import * as x509 from "@peculiar/x509";
import { compactVerify, decodeProtectedHeader, importX509 } from "jose";
import { APPLE_ROOT_CA_G3_B64 } from "./root.ts";

x509.cryptoProvider.set(crypto);

const LEAF_OID = "1.2.840.113635.100.6.11.1";
const INTERMEDIATE_OID = "1.2.840.113635.100.6.2.1";
export const BUNDLE_ID = "com.rhinografix.gymbro";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sameBytes = (a: ArrayBuffer, b: Uint8Array) => {
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

export class AppleSignatureError extends Error {}

export async function verifyAppleJWS<T = Record<string, unknown>>(jws: string): Promise<T> {
  const header = decodeProtectedHeader(jws);
  if (header.alg !== "ES256" || !Array.isArray(header.x5c) || header.x5c.length !== 3) {
    throw new AppleSignatureError("Unexpected JWS header");
  }
  const [leaf, intermediate, root] = header.x5c.map((c) => new x509.X509Certificate(b64(c)));
  if (!sameBytes(root.rawData, b64(APPLE_ROOT_CA_G3_B64))) throw new AppleSignatureError("Untrusted root");
  if (!(await intermediate.verify({ publicKey: root.publicKey, signatureOnly: true }))) {
    throw new AppleSignatureError("Intermediate not signed by Apple root");
  }
  if (!(await leaf.verify({ publicKey: intermediate.publicKey, signatureOnly: true }))) {
    throw new AppleSignatureError("Leaf not signed by intermediate");
  }
  if (!leaf.getExtension(LEAF_OID) || !intermediate.getExtension(INTERMEDIATE_OID)) {
    throw new AppleSignatureError("Missing App Store certificate extensions");
  }
  const key = await importX509(leaf.toString("pem"), "ES256");
  const { payload } = await compactVerify(jws, key);
  const claims = JSON.parse(new TextDecoder().decode(payload));
  // Certificates must have been valid when Apple signed this.
  const signedAt = new Date(claims.signedDate ?? Date.now());
  for (const c of [leaf, intermediate]) {
    if (signedAt < c.notBefore || signedAt > c.notAfter) throw new AppleSignatureError("Certificate not valid at signing time");
  }
  return claims as T;
}

/** JWSTransactionDecodedPayload, the fields we use. */
export interface AppleTransaction {
  transactionId: string;
  originalTransactionId: string;
  bundleId: string;
  productId: string;
  purchaseDate: number;
  environment: string;
  storefront?: string;
  price?: number; // milliunits
  currency?: string;
  revocationDate?: number;
  revocationReason?: number;
  signedDate: number;
}
