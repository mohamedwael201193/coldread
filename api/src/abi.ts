// Coldread contract ABI — GENERATED from the build artifact
// (contracts/out/Coldread.sol/Coldread.json) by
// contracts/script/export-abi.mjs. Do not edit by hand: regenerate after
// every contract change (forge build, then node script/export-abi.mjs,
// then node scripts/export-abi.mjs to re-export for tools/).
// Builder 1 (contracts) owns Coldread.sol; this file is its mirror.
// Function selectors / event topics are what the relayer allowlist and
// the indexer rely on.
export const COLDREAD_ABI = [
  {
    type: "function",
    name: "ackRelease",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "signerIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "ok",
        type: "bool",
        internalType: "bool"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "sig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "acks",
    inputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "",
        type: "uint8",
        internalType: "uint8"
      }
    ],
    outputs: [
      {
        name: "",
        type: "uint8",
        internalType: "uint8"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "commitScores",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "commitHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "sig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "commitShortlist",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "appIds",
        type: "bytes32[]",
        internalType: "bytes32[]"
      },
      {
        name: "signerIdx",
        type: "uint8[]",
        internalType: "uint8[]"
      },
      {
        name: "sigs",
        type: "bytes[]",
        internalType: "bytes[]"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "createJob",
    inputs: [
      {
        name: "p",
        type: "tuple",
        internalType: "struct Coldread.JobParams",
        components: [
          {
            name: "employer",
            type: "address",
            internalType: "address"
          },
          {
            name: "panel",
            type: "address[]",
            internalType: "address[]"
          },
          {
            name: "panelKemHash",
            type: "bytes32[]",
            internalType: "bytes32[]"
          },
          {
            name: "employerKemHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "threshold",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "maxShortlist",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "minApplicants",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "maxApplications",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "applyDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "scoreCommitWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "reviewDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "revealWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "metaHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "panelMultisig",
            type: "address",
            internalType: "address"
          },
          {
            name: "nonce",
            type: "uint256",
            internalType: "uint256"
          },
          {
            name: "sigDeadline",
            type: "uint64",
            internalType: "uint64"
          }
        ]
      },
      {
        name: "meta",
        type: "bytes",
        internalType: "bytes"
      },
      {
        name: "employerSig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "digestAck",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "envHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "signerIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "ok",
        type: "bool",
        internalType: "bool"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestApply",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "applicant",
        type: "address",
        internalType: "address"
      },
      {
        name: "skillsHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "identityHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "kCommit",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestCreate",
    inputs: [
      {
        name: "employer",
        type: "address",
        internalType: "address"
      },
      {
        name: "nonce",
        type: "uint256",
        internalType: "uint256"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "paramsHash",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestRelease",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "kCommit",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "envHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestScoreCommit",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "member",
        type: "address",
        internalType: "address"
      },
      {
        name: "commitHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestShortlist",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "activeCount",
        type: "uint16",
        internalType: "uint16"
      },
      {
        name: "appIdsHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "scoresRoot",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "digestWithdraw",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "employerNonce",
    inputs: [
      {
        name: "",
        type: "address",
        internalType: "address"
      }
    ],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "getApp",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct Coldread.App",
        components: [
          {
            name: "applicant",
            type: "address",
            internalType: "address"
          },
          {
            name: "jobId",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "skillsHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "identityHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "kCommit",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "appliedBlock",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "appliedAt",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "status",
            type: "uint8",
            internalType: "enum Coldread.AppStatus"
          },
          {
            name: "envHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "releasedBlock",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "releasedAt",
            type: "uint64",
            internalType: "uint64"
          }
        ]
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "getJob",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct Coldread.Job",
        components: [
          {
            name: "employer",
            type: "address",
            internalType: "address"
          },
          {
            name: "employerPkHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "employerKemHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "n",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "k",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "maxShortlist",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "minApplicants",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "maxApplications",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "applyDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "scoreCommitWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "reviewDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "revealWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "metaHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "panelMultisig",
            type: "address",
            internalType: "address"
          },
          {
            name: "createdBlock",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "applicationCount",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "activeCount",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "shortlistCount",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "commitCount",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "revealCount",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "committed",
            type: "bool",
            internalType: "bool"
          },
          {
            name: "committedBlock",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "committedAt",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "revealDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "shortlistHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "expiredMarked",
            type: "bool",
            internalType: "bool"
          }
        ]
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "jobAppIds",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "offset",
        type: "uint256",
        internalType: "uint256"
      },
      {
        name: "limit",
        type: "uint256",
        internalType: "uint256"
      }
    ],
    outputs: [
      {
        name: "out",
        type: "bytes32[]",
        internalType: "bytes32[]"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "markExpired",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "neverRevealable",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [
      {
        name: "revealable",
        type: "bool",
        internalType: "bool"
      },
      {
        name: "reason",
        type: "uint8",
        internalType: "uint8"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "nextJobId",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "orderingProof",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [
      {
        name: "appliedBlock",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "committedBlock",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "releasedBlock",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "ok",
        type: "bool",
        internalType: "bool"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "panelOf",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "panel",
        type: "address[]",
        internalType: "address[]"
      },
      {
        name: "pkHash",
        type: "bytes32[]",
        internalType: "bytes32[]"
      },
      {
        name: "kemHash",
        type: "bytes32[]",
        internalType: "bytes32[]"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "paramsHashOf",
    inputs: [
      {
        name: "p",
        type: "tuple",
        internalType: "struct Coldread.JobParams",
        components: [
          {
            name: "employer",
            type: "address",
            internalType: "address"
          },
          {
            name: "panel",
            type: "address[]",
            internalType: "address[]"
          },
          {
            name: "panelKemHash",
            type: "bytes32[]",
            internalType: "bytes32[]"
          },
          {
            name: "employerKemHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "threshold",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "maxShortlist",
            type: "uint8",
            internalType: "uint8"
          },
          {
            name: "minApplicants",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "maxApplications",
            type: "uint16",
            internalType: "uint16"
          },
          {
            name: "applyDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "scoreCommitWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "reviewDeadline",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "revealWindow",
            type: "uint64",
            internalType: "uint64"
          },
          {
            name: "metaHash",
            type: "bytes32",
            internalType: "bytes32"
          },
          {
            name: "panelMultisig",
            type: "address",
            internalType: "address"
          },
          {
            name: "nonce",
            type: "uint256",
            internalType: "uint256"
          },
          {
            name: "sigDeadline",
            type: "uint64",
            internalType: "uint64"
          }
        ]
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "pure"
  },
  {
    type: "function",
    name: "precompiles",
    inputs: [],
    outputs: [
      {
        name: "verifyPrecompile",
        type: "address",
        internalType: "address"
      },
      {
        name: "keysPrecompile",
        type: "address",
        internalType: "address"
      }
    ],
    stateMutability: "pure"
  },
  {
    type: "function",
    name: "release",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "envelope",
        type: "bytes",
        internalType: "bytes"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "sig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "revealScores",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "doc",
        type: "bytes",
        internalType: "bytes"
      },
      {
        name: "salt",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "scoreCommitHashOf",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        internalType: "uint8"
      },
      {
        name: "docHash",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "salt",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "pure"
  },
  {
    type: "function",
    name: "scoreStatus",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "commits",
        type: "bytes32[]",
        internalType: "bytes32[]"
      },
      {
        name: "docs",
        type: "bytes32[]",
        internalType: "bytes32[]"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "stateOf",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      }
    ],
    outputs: [
      {
        name: "",
        type: "uint8",
        internalType: "enum Coldread.JobState"
      }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "submitApplication",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "applicant",
        type: "address",
        internalType: "address"
      },
      {
        name: "skillsEnvelope",
        type: "bytes",
        internalType: "bytes"
      },
      {
        name: "identityCt",
        type: "bytes",
        internalType: "bytes"
      },
      {
        name: "kCommit",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "sig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      }
    ],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "withdraw",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        internalType: "bytes32"
      },
      {
        name: "sigDeadline",
        type: "uint64",
        internalType: "uint64"
      },
      {
        name: "sig",
        type: "bytes",
        internalType: "bytes"
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "event",
    name: "ApplicationSubmitted",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "appId",
        type: "bytes32",
        indexed: true,
        internalType: "bytes32"
      },
      {
        name: "applicant",
        type: "address",
        indexed: true,
        internalType: "address"
      },
      {
        name: "skillsHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "identityHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "kCommit",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "skillsEnvelope",
        type: "bytes",
        indexed: false,
        internalType: "bytes"
      },
      {
        name: "identityCt",
        type: "bytes",
        indexed: false,
        internalType: "bytes"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "ApplicationWithdrawn",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "appId",
        type: "bytes32",
        indexed: true,
        internalType: "bytes32"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "JobCreated",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "employer",
        type: "address",
        indexed: true,
        internalType: "address"
      },
      {
        name: "panel",
        type: "address[]",
        indexed: false,
        internalType: "address[]"
      },
      {
        name: "threshold",
        type: "uint8",
        indexed: false,
        internalType: "uint8"
      },
      {
        name: "maxShortlist",
        type: "uint8",
        indexed: false,
        internalType: "uint8"
      },
      {
        name: "minApplicants",
        type: "uint16",
        indexed: false,
        internalType: "uint16"
      },
      {
        name: "maxApplications",
        type: "uint16",
        indexed: false,
        internalType: "uint16"
      },
      {
        name: "applyDeadline",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "scoreCommitWindow",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "reviewDeadline",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "revealWindow",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "metaHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "panelKemHash",
        type: "bytes32[]",
        indexed: false,
        internalType: "bytes32[]"
      },
      {
        name: "employerKemHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "panelPkHash",
        type: "bytes32[]",
        indexed: false,
        internalType: "bytes32[]"
      },
      {
        name: "employerPkHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "panelMultisig",
        type: "address",
        indexed: false,
        internalType: "address"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "meta",
        type: "bytes",
        indexed: false,
        internalType: "bytes"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "JobExpired",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "KeyReleased",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "appId",
        type: "bytes32",
        indexed: true,
        internalType: "bytes32"
      },
      {
        name: "envHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "envelope",
        type: "bytes",
        indexed: false,
        internalType: "bytes"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "ReleaseAcked",
    inputs: [
      {
        name: "appId",
        type: "bytes32",
        indexed: true,
        internalType: "bytes32"
      },
      {
        name: "signerIdx",
        type: "uint8",
        indexed: true,
        internalType: "uint8"
      },
      {
        name: "ok",
        type: "bool",
        indexed: false,
        internalType: "bool"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "ScoresCommitted",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        indexed: true,
        internalType: "uint8"
      },
      {
        name: "member",
        type: "address",
        indexed: false,
        internalType: "address"
      },
      {
        name: "commitHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "ScoresRevealed",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "memberIdx",
        type: "uint8",
        indexed: true,
        internalType: "uint8"
      },
      {
        name: "member",
        type: "address",
        indexed: false,
        internalType: "address"
      },
      {
        name: "docHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "doc",
        type: "bytes",
        indexed: false,
        internalType: "bytes"
      }
    ],
    anonymous: false
  },
  {
    type: "event",
    name: "ShortlistCommitted",
    inputs: [
      {
        name: "jobId",
        type: "uint64",
        indexed: true,
        internalType: "uint64"
      },
      {
        name: "shortlistHash",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "appIds",
        type: "bytes32[]",
        indexed: false,
        internalType: "bytes32[]"
      },
      {
        name: "scoresRoot",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32"
      },
      {
        name: "signerIdx",
        type: "uint8[]",
        indexed: false,
        internalType: "uint8[]"
      },
      {
        name: "atBlock",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      },
      {
        name: "revealDeadline",
        type: "uint64",
        indexed: false,
        internalType: "uint64"
      }
    ],
    anonymous: false
  },
  {
    type: "error",
    name: "AlreadyAcked",
    inputs: []
  },
  {
    type: "error",
    name: "AlreadyApplied",
    inputs: []
  },
  {
    type: "error",
    name: "AlreadyCommitted",
    inputs: []
  },
  {
    type: "error",
    name: "AlreadyCommittedScores",
    inputs: []
  },
  {
    type: "error",
    name: "AlreadyMarked",
    inputs: []
  },
  {
    type: "error",
    name: "ApplicantIsPanelOrEmployer",
    inputs: []
  },
  {
    type: "error",
    name: "BadAckSigner",
    inputs: []
  },
  {
    type: "error",
    name: "BadDeadlines",
    inputs: []
  },
  {
    type: "error",
    name: "BadMaxApplications",
    inputs: []
  },
  {
    type: "error",
    name: "BadMinApplicants",
    inputs: []
  },
  {
    type: "error",
    name: "BadShortlistCap",
    inputs: []
  },
  {
    type: "error",
    name: "BadSignature",
    inputs: [
      {
        name: "who",
        type: "address",
        internalType: "address"
      }
    ]
  },
  {
    type: "error",
    name: "BadSize",
    inputs: [
      {
        name: "field",
        type: "uint8",
        internalType: "uint8"
      }
    ]
  },
  {
    type: "error",
    name: "BadThreshold",
    inputs: []
  },
  {
    type: "error",
    name: "BeforeCommit",
    inputs: []
  },
  {
    type: "error",
    name: "CommitMismatch",
    inputs: []
  },
  {
    type: "error",
    name: "CommitWindowClosed",
    inputs: []
  },
  {
    type: "error",
    name: "EmployerInPanel",
    inputs: []
  },
  {
    type: "error",
    name: "KemHashInvalid",
    inputs: []
  },
  {
    type: "error",
    name: "KeyNotUsable",
    inputs: [
      {
        name: "who",
        type: "address",
        internalType: "address"
      },
      {
        name: "code",
        type: "uint8",
        internalType: "uint8"
      }
    ]
  },
  {
    type: "error",
    name: "MetaHashMismatch",
    inputs: []
  },
  {
    type: "error",
    name: "MetaTooLarge",
    inputs: []
  },
  {
    type: "error",
    name: "NoCommit",
    inputs: []
  },
  {
    type: "error",
    name: "NonceUsed",
    inputs: []
  },
  {
    type: "error",
    name: "NotApplied",
    inputs: []
  },
  {
    type: "error",
    name: "NotAscending",
    inputs: []
  },
  {
    type: "error",
    name: "NotEnoughApplicants",
    inputs: []
  },
  {
    type: "error",
    name: "NotEnoughScores",
    inputs: []
  },
  {
    type: "error",
    name: "NotEnoughSigners",
    inputs: []
  },
  {
    type: "error",
    name: "NotExpired",
    inputs: []
  },
  {
    type: "error",
    name: "NotInReview",
    inputs: []
  },
  {
    type: "error",
    name: "NotJobApp",
    inputs: []
  },
  {
    type: "error",
    name: "NotOpen",
    inputs: []
  },
  {
    type: "error",
    name: "NotPanelMember",
    inputs: []
  },
  {
    type: "error",
    name: "NotReleased",
    inputs: []
  },
  {
    type: "error",
    name: "NotShortlisted",
    inputs: []
  },
  {
    type: "error",
    name: "PanelDuplicate",
    inputs: []
  },
  {
    type: "error",
    name: "PanelKeyReuse",
    inputs: []
  },
  {
    type: "error",
    name: "PanelSize",
    inputs: []
  },
  {
    type: "error",
    name: "RevealNotOpen",
    inputs: []
  },
  {
    type: "error",
    name: "RevealWindowClosed",
    inputs: []
  },
  {
    type: "error",
    name: "ScoresAlreadyRevealed",
    inputs: []
  },
  {
    type: "error",
    name: "ScoresNotRevealed",
    inputs: [
      {
        name: "member",
        type: "address",
        internalType: "address"
      }
    ]
  },
  {
    type: "error",
    name: "ShortlistEmpty",
    inputs: []
  },
  {
    type: "error",
    name: "ShortlistTooLarge",
    inputs: []
  },
  {
    type: "error",
    name: "SigExpired",
    inputs: []
  },
  {
    type: "error",
    name: "SignerNotAscending",
    inputs: []
  },
  {
    type: "error",
    name: "TooManyApplications",
    inputs: []
  },
  {
    type: "error",
    name: "UnknownApp",
    inputs: []
  },
  {
    type: "error",
    name: "UnknownJob",
    inputs: []
  },
  {
    type: "error",
    name: "WithdrawLocked",
    inputs: []
  },
] as const;
