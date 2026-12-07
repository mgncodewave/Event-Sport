/**
 * Generates an Ed25519 key pair for signing tickets (P08, doc 09 §9.3).
 *
 *   npm run tickets:keys            prints a pair, nothing is written anywhere
 *   npm run tickets:keys -- k2      same, for the key identifier "k2" (rotation)
 *
 * The PRIVATE key goes into the secret vault of the server (TICKET_SIGNING_KEY) and nowhere else: not in the repository,
 * not in a chat, not in a browser variable. The PUBLIC key is not a secret: it goes into TICKET_PUBLIC_KEYS (and, from
 * P09, into the door application's manifest). This script never commits or stores a key.
 */
import { randomBytes } from "node:crypto";
import { formatPublicKeys, isValidKid, publicKeyOf, toBase64Url } from "../src/lib/crypto/ticket";

const out = (line: string) => process.stdout.write(`${line}\n`);
const kid = process.argv[2] ?? "k1";
if (!isValidKid(kid)) {
  console.error('The key identifier is 1 to 16 letters, digits, "-" or "_".');
  process.exit(1);
}
const privateKey = new Uint8Array(randomBytes(32));
const publicKey = publicKeyOf(privateKey);

out(`# Key "${kid}" generated ${new Date().toISOString()}. Keep the private line secret.`);
out(`TICKET_KEY_ID=${kid}`);
out(`TICKET_SIGNING_KEY=${toBase64Url(privateKey)}`);
out(`# Add this to TICKET_PUBLIC_KEYS (comma-separated; during a rotation the old key stays listed):`);
out(`TICKET_PUBLIC_KEYS=${formatPublicKeys(new Map([[kid, publicKey]]))}`);
