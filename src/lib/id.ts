import { customAlphabet } from "nanoid";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
const nanoid = customAlphabet(alphabet, 24);

/** Identificador no secuencial estable para entidades de dominio. */
export function createId(): string {
  return nanoid();
}
