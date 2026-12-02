// The default review panel for jobs posted from QoreX: three QoreX wallets
// the Coldread builder runs on the Diana testnet. Each has an ML-DSA-87 key
// registered with proof of possession, an ML-KEM-1024 key, and a signed
// recipient card at /cards/<qor1>.json. Public addresses only.
export const WALLET_PANEL = [
  { qor: 'qor18gte990kma2u4s3sse0drax6cd0x2tu0jpcefk', evm: '0x3A179295F6DF55CaC230865eD1F4dAc35E652f8F', label: 'Coldread panel wallet 1' },
  { qor: 'qor1vn2u4atwxhecpve64ehvup2a80gyfyjwyt75v0', evm: '0x64d5caF56e35f380B33aaE6EcE055d3bd044924E', label: 'Coldread panel wallet 2' },
  { qor: 'qor1t3gxknh8ht0un29n6ekh8z8rm00ykf0k9m83sc', evm: '0x5c506B4ee7bADFc9a8B3D66D7388E3DBDE4b25f6', label: 'Coldread panel wallet 3' },
] as const;
