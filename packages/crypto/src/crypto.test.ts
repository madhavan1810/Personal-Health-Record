import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  encryptRecord,
  decryptRecord,
  packEncryptedBlob,
  unpackEncryptedBlob,
  secureCompare,
  generateToken,
  hashToken,
} from './index';

describe('@chr/crypto', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Encryption/Decryption', () => {
    it('should successfully encrypt and decrypt a string', () => {
      const plaintext = 'Patient notes: history of hypertension.';
      const encrypted = encryptRecord(plaintext);
      
      expect(encrypted.ciphertext).toBeInstanceOf(Buffer);
      expect(encrypted.iv).toBeInstanceOf(Buffer);
      expect(encrypted.authTag).toBeInstanceOf(Buffer);
      
      const decrypted = decryptRecord(encrypted.ciphertext, encrypted.iv, encrypted.authTag);
      expect(decrypted).toBe(plaintext);
    });

    it('should fail decryption if auth tag is tampered', () => {
      const plaintext = 'Sensitive data';
      const encrypted = encryptRecord(plaintext);
      
      const tamperedAuthTag = Buffer.from(encrypted.authTag);
      tamperedAuthTag[0] = tamperedAuthTag[0] ^ 1; 

      expect(() => {
        decryptRecord(encrypted.ciphertext, encrypted.iv, tamperedAuthTag);
      }).toThrow();
    });

    it('should fail decryption if ciphertext is tampered', () => {
      const plaintext = 'Sensitive data';
      const encrypted = encryptRecord(plaintext);
      
      const tamperedCipher = Buffer.from(encrypted.ciphertext);
      if (tamperedCipher.length > 0) {
        tamperedCipher[0] = tamperedCipher[0] ^ 1;
      }

      expect(() => {
        decryptRecord(tamperedCipher, encrypted.iv, encrypted.authTag);
      }).toThrow();
    });
  });

  describe('Blob Packing/Unpacking', () => {
    it('should pack and unpack blob components identically', () => {
      const plaintext = 'Another record text';
      const encrypted = encryptRecord(plaintext);
      
      const packed = packEncryptedBlob(encrypted);
      expect(packed).toBeInstanceOf(Buffer);
      
      const unpacked = unpackEncryptedBlob(packed);
      expect(unpacked.iv.equals(encrypted.iv)).toBe(true);
      expect(unpacked.authTag.equals(encrypted.authTag)).toBe(true);
      expect(unpacked.ciphertext.equals(encrypted.ciphertext)).toBe(true);
      
      const decrypted = decryptRecord(unpacked.ciphertext, unpacked.iv, unpacked.authTag);
      expect(decrypted).toBe(plaintext);
    });
  });

  describe('secureCompare', () => {
    it('should return true for identical strings', () => {
      expect(secureCompare('secret_token', 'secret_token')).toBe(true);
    });

    it('should return false for different strings of same length', () => {
      expect(secureCompare('secret_token1', 'secret_token2')).toBe(false);
    });

    it('should return false for strings of different length', () => {
      expect(secureCompare('secret', 'secret_longer')).toBe(false);
    });
  });

  describe('Tokens', () => {
    it('should generate a 32-byte hex token (64 chars) by default', () => {
      const token = generateToken();
      expect(typeof token).toBe('string');
      expect(token.length).toBe(64); 
    });

    it('should hash a token deterministically', () => {
      const token = 'my-token';
      const hash1 = hashToken(token);
      const hash2 = hashToken(token);
      expect(hash1).toBe(hash2);
      expect(hash1.length).toBe(64);
    });
  });
});
