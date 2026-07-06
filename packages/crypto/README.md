# @chr/crypto

This package handles all cryptographic operations for the CHR-System, primarily focused on the AES-256-GCM encryption of sensitive Patient Health Information (PHI) at rest.

## Core Responsibilities

1. **PHI Encryption at Rest**: Encrypts sensitive fields (such as clinical notes, diagnoses, and medical histories) before they are persisted to the database.
2. **Secure Tokens**: Provides cryptographically secure random token generation and hashing for session management and one-time links.
3. **Constant-Time Comparison**: Mitigates timing attacks when comparing sensitive strings like hashes or tokens.

## Encryption Implementation Details

- **Algorithm**: AES-256-GCM (Galois/Counter Mode)
- **Key Requirement**: A strict 32-byte (256-bit) encryption key provided via the `RECORD_ENCRYPTION_KEY` environment variable (base64 encoded).
- **Initialization Vector (IV)**: A unique 96-bit (12-byte) IV is securely generated via `crypto.randomBytes` for each encryption operation, as recommended by NIST for GCM.
- **Authentication (AEAD)**: A 128-bit authentication tag is generated during encryption. Decryption strictly enforces tag verification to guarantee that the ciphertext has not been tampered with or corrupted in transit/storage.

### Key Rotation Strategy (Future Work)
Currently, a single master key is used. A future key rotation system is planned. The database schema stores the `iv` and `authTag` explicitly, which allows for future schema migrations to include a `keyVersion` field, enabling seamless transitioning and background re-encryption of legacy records.

## Usage in Next.js
The crypto module is instantiated server-side only. All methods are synchronous (except where Node's `crypto` delegates to the thread pool) to ensure deterministic encryption during database operations.
