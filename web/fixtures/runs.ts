// Engine output for the five hero pairs of packages/core/src/fixtures/heroes (our own code, not pull request code):
// discover → planInputs → run with the in-process executor, the date hero with the `2024-MM-DD` template proposal.
// Recorded once on 2026-12-19 so the preview shows what the engine really finds. Data only.
import type { FunctionPair, FunctionReport } from "@unsaid/core";

export const runs: Record<"csv" | "brightness" | "currency" | "group" | "date", { pair: FunctionPair; report: FunctionReport }> = {
  "csv": {
    "pair": {
      "id": "src/csv.ts#splitCsvLine",
      "name": "splitCsvLine",
      "old": {
        "path": "src/csv.ts",
        "exportName": "splitCsvLine"
      },
      "new": {
        "path": "src/csv.ts",
        "exportName": "splitCsvLine"
      },
      "tier": 1,
      "async": false,
      "params": [
        {
          "name": "line",
          "shape": {
            "kind": "string"
          },
          "optional": false,
          "typeText": "string"
        }
      ],
      "oldText": "export const splitCsvLine = (line: string): string[] => {\n  const fields: string[] = [''];\n  let quoted = false;\n  for (const char of line) {\n    if (char === '\"') quoted = !quoted;\n    else if (char === ',' && !quoted) fields.push('');\n    else fields[fields.length - 1] += char;\n  }\n  return fields;\n};",
      "newText": "export const splitCsvLine = (line: string): string[] =>\n  line.split(/,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/).map((field) => field.replaceAll('\"', ''));",
      "literals": {
        "numbers": [
          1
        ],
        "strings": [
          "\"",
          ",",
          ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)"
        ]
      }
    },
    "report": {
      "functionId": "src/csv.ts#splitCsvLine",
      "status": "ran",
      "inputsRun": 1176,
      "agreed": 1074,
      "groups": [
        {
          "id": "b3ab7db1",
          "functionId": "src/csv.ts#splitCsvLine",
          "kind": "length-changed",
          "path": "$",
          "count": 92,
          "minimal": {
            "args": [
              "\","
            ],
            "old": {
              "kind": "return",
              "value": [
                ","
              ]
            },
            "new": {
              "kind": "return",
              "value": [
                "",
                ""
              ]
            },
            "specIds": [
              "line:literal1"
            ]
          },
          "examples": [
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "specIds": [
                "line:literal2"
              ]
            },
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)^)]1"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)^)]1"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)^)]1"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "*,$\" "
              ],
              "old": {
                "kind": "return",
                "value": [
                  "*",
                  "$ "
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "*,$ "
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                "^(^ (b,\"(^"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "^(^ (b",
                  "(^"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "^(^ (b,(^"
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                "$^,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "$^",
                  "(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "$^,(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "^?: \","
              ],
              "old": {
                "kind": "return",
                "value": [
                  "^?: ,"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "^?: ",
                  ""
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)[\",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)b**1"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)[",
                  "(?=(?:[^]*[^]*)*[^]*$)b**1"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)[,(?=(?:[^]*[^]*)*[^]*$)b**1"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "]\","
              ],
              "old": {
                "kind": "return",
                "value": [
                  "],"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "]",
                  ""
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                ",??\")"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "??)"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",??)"
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                "),(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)*[^["
              ],
              "old": {
                "kind": "return",
                "value": [
                  ")",
                  "(?=(?:[^]*[^]*)*[^]*$)*[^["
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "),(?=(?:[^]*[^]*)*[^]*$)*[^["
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "a*,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)]$"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "a*",
                  "(?=(?:[^]*[^]*)*[^]*$)]$"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "a*,(?=(?:[^]*[^]*)*[^]*$)]$"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "*b=,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)[]"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "*b=",
                  "(?=(?:[^]*[^]*)*[^]*$)[]"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "*b=,(?=(?:[^]*[^]*)*[^]*$)[]"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "\"0,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)^\""
              ],
              "old": {
                "kind": "return",
                "value": [
                  "0,(?=(?:[^]*[^]*)*[^]*$)^"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "0",
                  "(?=(?:[^]*[^]*)*[^]*$)^"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "1abb,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "1abb",
                  "(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "1abb,(?=(?:[^]*[^]*)*[^]*$)"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ":,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)1=0a:"
              ],
              "old": {
                "kind": "return",
                "value": [
                  ":",
                  "(?=(?:[^]*[^]*)*[^]*$)1=0a:"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ":,(?=(?:[^]*[^]*)*[^]*$)1=0a:"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)10"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)10"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)10"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "a,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$))"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "a",
                  "(?=(?:[^]*[^]*)*[^]*$))"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "a,(?=(?:[^]*[^]*)*[^]*$))"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "$,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)^"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "$",
                  "(?=(?:[^]*[^]*)*[^]*$)^"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "$,(?=(?:[^]*[^]*)*[^]*$)^"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "$,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$) "
              ],
              "old": {
                "kind": "return",
                "value": [
                  "$",
                  "(?=(?:[^]*[^]*)*[^]*$) "
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "$,(?=(?:[^]*[^]*)*[^]*$) "
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ",)^0,\""
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  ")^0",
                  ""
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",)^0,"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            }
          ],
          "holds": [
            "line has an odd count of \""
          ]
        },
        {
          "id": "42cc44c2",
          "functionId": "src/csv.ts#splitCsvLine",
          "kind": "text-changed",
          "path": "$[]",
          "count": 10,
          "minimal": {
            "args": [
              ",\",["
            ],
            "old": {
              "kind": "return",
              "value": [
                "",
                ",["
              ]
            },
            "new": {
              "kind": "return",
              "value": [
                ",",
                "["
              ]
            },
            "specIds": [
              "line:literal1"
            ]
          },
          "examples": [
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$),?[10"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$),?[10"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)",
                  "?[10"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                " ,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)a,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)\"="
              ],
              "old": {
                "kind": "return",
                "value": [
                  " ",
                  "(?=(?:[^]*[^]*)*[^]*$)a,(?=(?:[^]*[^]*)*[^]*$)="
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  " ,(?=(?:[^]*[^]*)*[^]*$)a",
                  "(?=(?:[^]*[^]*)*[^]*$)="
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                " [,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)[:^,$"
              ],
              "old": {
                "kind": "return",
                "value": [
                  " [",
                  "(?=(?:[^]*[^]*)*[^]*$)[:^,$"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  " [,(?=(?:[^]*[^]*)*[^]*$)[:^",
                  "$"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "=,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)$]:1b,"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "=",
                  "(?=(?:[^]*[^]*)*[^]*$)$]:1b,"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "=,(?=(?:[^]*[^]*)*[^]*$)$]:1b",
                  ""
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)=,?("
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)=,?("
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)=",
                  "?("
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                " ),(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$),$"
              ],
              "old": {
                "kind": "return",
                "value": [
                  " )",
                  "(?=(?:[^]*[^]*)*[^]*$),$"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  " ),(?=(?:[^]*[^]*)*[^]*$)",
                  "$"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                "]0,\"==a,"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "]0",
                  "==a,"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "]0,==a",
                  ""
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)= =,(=^"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  "(?=(?:[^]*[^]*)*[^]*$)= =,(=^"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",(?=(?:[^]*[^]*)*[^]*$)= =",
                  "(=^"
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            },
            {
              "args": [
                ",\",0?^["
              ],
              "old": {
                "kind": "return",
                "value": [
                  "",
                  ",0?^["
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  ",",
                  "0?^["
                ]
              },
              "specIds": [
                "line:literal1"
              ]
            },
            {
              "args": [
                "*  b,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$),"
              ],
              "old": {
                "kind": "return",
                "value": [
                  "*  b",
                  "(?=(?:[^]*[^]*)*[^]*$),"
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  "*  b,(?=(?:[^]*[^]*)*[^]*$)",
                  ""
                ]
              },
              "specIds": [
                "line:literal0"
              ]
            }
          ],
          "holds": [
            "line has an odd count of \""
          ]
        }
      ],
      "env": {
        "timeZone": "Europe/Kyiv",
        "locale": "en-US",
        "frozenNow": 1797000000000
      },
      "seed": 4013743532,
      "ms": 74
    }
  },
  "brightness": {
    "pair": {
      "id": "src/image.ts#adjustBrightness",
      "name": "adjustBrightness",
      "old": {
        "path": "src/image.ts",
        "exportName": "adjustBrightness"
      },
      "new": {
        "path": "src/image.ts",
        "exportName": "adjustBrightness"
      },
      "tier": 1,
      "async": false,
      "params": [
        {
          "name": "data",
          "shape": {
            "kind": "bytes",
            "type": "Uint8Array"
          },
          "optional": false,
          "typeText": "Uint8Array"
        },
        {
          "name": "amount",
          "shape": {
            "kind": "number"
          },
          "optional": false,
          "typeText": "number"
        }
      ],
      "oldText": "export function adjustBrightness(data: Uint8Array, amount: number): Uint8Array {\n  const out = new Uint8Array(data.length);\n  data.forEach((level, i) => {\n    out[i] = i % 4 === 3 ? level : Math.max(0, Math.min(255, level + amount * 255));\n  });\n  return out;\n}",
      "newText": "export function adjustBrightness(data: Uint8Array, amount: number): Uint8Array {\n  const out = new Uint8Array(data.length);\n  data.forEach((level, i) => {\n    out[i] = i % 4 === 3 ? level : Math.max(0, Math.min(255, Math.round(level + amount * 255)));\n  });\n  return out;\n}",
      "literals": {
        "numbers": [
          0,
          3,
          4,
          255
        ],
        "strings": []
      }
    },
    "report": {
      "functionId": "src/image.ts#adjustBrightness",
      "status": "ran",
      "inputsRun": 1936,
      "agreed": 1822,
      "groups": [
        {
          "id": "01c70ccd",
          "functionId": "src/image.ts#adjustBrightness",
          "kind": "number-changed",
          "path": "$[]",
          "count": 114,
          "minimal": {
            "args": [
              {
                "$": "bytes",
                "type": "Uint8Array",
                "values": [
                  0
                ]
              },
              0.07
            ],
            "old": {
              "kind": "return",
              "value": {
                "$": "bytes",
                "type": "Uint8Array",
                "values": [
                  17
                ]
              }
            },
            "new": {
              "kind": "return",
              "value": {
                "$": "bytes",
                "type": "Uint8Array",
                "values": [
                  18
                ]
              }
            },
            "specIds": [
              "data:type0",
              "amount:type1"
            ]
          },
          "examples": [
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    64,
                    104,
                    244,
                    251
                  ]
                },
                -0.851
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    0,
                    26,
                    251
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    0,
                    27,
                    251
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    116,
                    245,
                    19,
                    251,
                    244,
                    46,
                    13,
                    79
                  ]
                },
                -0.115
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    86,
                    215,
                    0,
                    251,
                    214,
                    16,
                    0,
                    79
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    87,
                    216,
                    0,
                    251,
                    215,
                    17,
                    0,
                    79
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    149,
                    171,
                    55,
                    180,
                    185
                  ]
                },
                0.43
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    164,
                    180,
                    255
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    165,
                    180,
                    255
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    5
                  ]
                },
                -0.004
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    3
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    4
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    81,
                    233
                  ]
                },
                0.618
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    238,
                    255
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    239,
                    255
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    36,
                    79,
                    242,
                    14,
                    185,
                    174,
                    53,
                    91
                  ]
                },
                0.521
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    168,
                    211,
                    255,
                    14,
                    255,
                    255,
                    185,
                    91
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    169,
                    212,
                    255,
                    14,
                    255,
                    255,
                    186,
                    91
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    196,
                    200,
                    111,
                    230,
                    26,
                    237
                  ]
                },
                0.749
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    255,
                    230,
                    216,
                    255
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    255,
                    230,
                    217,
                    255
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    116,
                    226,
                    97,
                    14,
                    168,
                    203,
                    58
                  ]
                },
                0.171
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    159,
                    255,
                    140,
                    14,
                    211,
                    246,
                    101
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    160,
                    255,
                    141,
                    14,
                    212,
                    247,
                    102
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    62,
                    154,
                    124
                  ]
                },
                0.187
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    109,
                    201,
                    171
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    110,
                    202,
                    172
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    215,
                    16,
                    43,
                    19,
                    231,
                    239,
                    103,
                    54
                  ]
                },
                -0.326
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    131,
                    0,
                    0,
                    19,
                    147,
                    155,
                    19,
                    54
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    132,
                    0,
                    0,
                    19,
                    148,
                    156,
                    20,
                    54
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    97,
                    34,
                    60
                  ]
                },
                -0.017
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    92,
                    29,
                    55
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    93,
                    30,
                    56
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    149,
                    4,
                    36,
                    3,
                    1,
                    13,
                    3
                  ]
                },
                0.211
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    202,
                    57,
                    89,
                    3,
                    54,
                    66,
                    56
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    203,
                    58,
                    90,
                    3,
                    55,
                    67,
                    57
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    43,
                    139,
                    68,
                    127,
                    109,
                    170
                  ]
                },
                0.461
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    160,
                    255,
                    185,
                    127,
                    226,
                    255
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    161,
                    255,
                    186,
                    127,
                    227,
                    255
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    125,
                    102,
                    65,
                    179,
                    196,
                    28,
                    77
                  ]
                },
                -0.488
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    0,
                    0,
                    179,
                    71,
                    0,
                    0
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    1,
                    0,
                    0,
                    179,
                    72,
                    0,
                    0
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    184,
                    65
                  ]
                },
                0.457
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    181
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    182
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    74,
                    80,
                    211,
                    213,
                    216
                  ]
                },
                -0.816
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    0,
                    2,
                    213,
                    7
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    0,
                    3,
                    213,
                    8
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    205,
                    149,
                    17,
                    60
                  ]
                },
                0.508
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    146,
                    60
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    255,
                    147,
                    60
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    163,
                    123,
                    172,
                    32,
                    214
                  ]
                },
                0.392
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    222,
                    255,
                    32,
                    255
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    255,
                    223,
                    255,
                    32,
                    255
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    176,
                    214,
                    81,
                    49,
                    166
                  ]
                },
                -0.613
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    19,
                    57,
                    0,
                    49,
                    9
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    20,
                    58,
                    0,
                    49,
                    10
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            },
            {
              "args": [
                {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    40,
                    195,
                    181,
                    216,
                    229,
                    251,
                    169
                  ]
                },
                -0.217
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    139,
                    125,
                    216,
                    173,
                    195,
                    113
                  ]
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "bytes",
                  "type": "Uint8Array",
                  "values": [
                    0,
                    140,
                    126,
                    216,
                    174,
                    196,
                    114
                  ]
                }
              },
              "specIds": [
                "data:type0",
                "amount:type2"
              ]
            }
          ],
          "holds": [
            "amount is not an integer"
          ]
        }
      ],
      "env": {
        "timeZone": "Europe/Kyiv",
        "locale": "en-US",
        "frozenNow": 1797000000000
      },
      "seed": 1789081867,
      "ms": 116
    }
  },
  "currency": {
    "pair": {
      "id": "lib/payments.ts#formatCurrency",
      "name": "formatCurrency",
      "old": {
        "path": "lib/payments.ts",
        "exportName": "formatCurrency"
      },
      "new": {
        "path": "lib/payments.ts",
        "exportName": "formatCurrency"
      },
      "tier": 1,
      "async": false,
      "params": [
        {
          "name": "amount",
          "shape": {
            "kind": "number"
          },
          "optional": false,
          "typeText": "number"
        }
      ],
      "oldText": "export function formatCurrency(amount: number): string {\n  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);\n}",
      "newText": "export function formatCurrency(amount: number, digits?: number): string {\n  return formatMoney(amount, digits);\n}",
      "literals": {
        "numbers": [
          0
        ],
        "strings": [
          "USD",
          "currency",
          "en-US"
        ]
      }
    },
    "report": {
      "functionId": "lib/payments.ts#formatCurrency",
      "status": "ran",
      "inputsRun": 1037,
      "agreed": 0,
      "groups": [
        {
          "id": "262793e4",
          "functionId": "lib/payments.ts#formatCurrency",
          "kind": "text-changed",
          "path": "$",
          "count": 1037,
          "minimal": {
            "args": [
              0
            ],
            "old": {
              "kind": "return",
              "value": "$0.00"
            },
            "new": {
              "kind": "return",
              "value": "$0"
            },
            "specIds": [
              "amount:literal0"
            ]
          },
          "examples": [
            {
              "args": [
                999.85
              ],
              "old": {
                "kind": "return",
                "value": "$999.85"
              },
              "new": {
                "kind": "return",
                "value": "$1,000"
              },
              "specIds": [
                "amount:type1"
              ]
            },
            {
              "args": [
                -738.62
              ],
              "old": {
                "kind": "return",
                "value": "-$738.62"
              },
              "new": {
                "kind": "return",
                "value": "-$739"
              },
              "specIds": [
                "amount:type1"
              ]
            },
            {
              "args": [
                -1.786
              ],
              "old": {
                "kind": "return",
                "value": "-$1.79"
              },
              "new": {
                "kind": "return",
                "value": "-$2"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                -43
              ],
              "old": {
                "kind": "return",
                "value": "-$43.00"
              },
              "new": {
                "kind": "return",
                "value": "-$43"
              },
              "specIds": [
                "amount:type0"
              ]
            },
            {
              "args": [
                0
              ],
              "old": {
                "kind": "return",
                "value": "$0.00"
              },
              "new": {
                "kind": "return",
                "value": "$0"
              },
              "specIds": [
                "amount:literal0"
              ]
            },
            {
              "args": [
                65
              ],
              "old": {
                "kind": "return",
                "value": "$65.00"
              },
              "new": {
                "kind": "return",
                "value": "$65"
              },
              "specIds": [
                "amount:type0"
              ]
            },
            {
              "args": [
                0.16
              ],
              "old": {
                "kind": "return",
                "value": "$0.16"
              },
              "new": {
                "kind": "return",
                "value": "$0"
              },
              "specIds": [
                "amount:type1"
              ]
            },
            {
              "args": [
                -1
              ],
              "old": {
                "kind": "return",
                "value": "-$1.00"
              },
              "new": {
                "kind": "return",
                "value": "-$1"
              },
              "specIds": [
                "amount:literal0"
              ]
            },
            {
              "args": [
                -137.78
              ],
              "old": {
                "kind": "return",
                "value": "-$137.78"
              },
              "new": {
                "kind": "return",
                "value": "-$138"
              },
              "specIds": [
                "amount:type1"
              ]
            },
            {
              "args": [
                -64
              ],
              "old": {
                "kind": "return",
                "value": "-$64.00"
              },
              "new": {
                "kind": "return",
                "value": "-$64"
              },
              "specIds": [
                "amount:type0"
              ]
            },
            {
              "args": [
                -39
              ],
              "old": {
                "kind": "return",
                "value": "-$39.00"
              },
              "new": {
                "kind": "return",
                "value": "-$39"
              },
              "specIds": [
                "amount:type0"
              ]
            },
            {
              "args": [
                -0.581
              ],
              "old": {
                "kind": "return",
                "value": "-$0.58"
              },
              "new": {
                "kind": "return",
                "value": "-$1"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                1
              ],
              "old": {
                "kind": "return",
                "value": "$1.00"
              },
              "new": {
                "kind": "return",
                "value": "$1"
              },
              "specIds": [
                "amount:literal0"
              ]
            },
            {
              "args": [
                91
              ],
              "old": {
                "kind": "return",
                "value": "$91.00"
              },
              "new": {
                "kind": "return",
                "value": "$91"
              },
              "specIds": [
                "amount:type0"
              ]
            },
            {
              "args": [
                1.623
              ],
              "old": {
                "kind": "return",
                "value": "$1.62"
              },
              "new": {
                "kind": "return",
                "value": "$2"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                -0.901
              ],
              "old": {
                "kind": "return",
                "value": "-$0.90"
              },
              "new": {
                "kind": "return",
                "value": "-$1"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                0.211
              ],
              "old": {
                "kind": "return",
                "value": "$0.21"
              },
              "new": {
                "kind": "return",
                "value": "$0"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                75.97
              ],
              "old": {
                "kind": "return",
                "value": "$75.97"
              },
              "new": {
                "kind": "return",
                "value": "$76"
              },
              "specIds": [
                "amount:type1"
              ]
            },
            {
              "args": [
                -0.006
              ],
              "old": {
                "kind": "return",
                "value": "-$0.01"
              },
              "new": {
                "kind": "return",
                "value": "-$0"
              },
              "specIds": [
                "amount:type2"
              ]
            },
            {
              "args": [
                50.5
              ],
              "old": {
                "kind": "return",
                "value": "$50.50"
              },
              "new": {
                "kind": "return",
                "value": "$51"
              },
              "specIds": [
                "amount:type1"
              ]
            }
          ],
          "holds": []
        }
      ],
      "env": {
        "timeZone": "Europe/Kyiv",
        "locale": "en-US",
        "frozenNow": 1797000000000
      },
      "seed": 2725471958,
      "ms": 225
    }
  },
  "group": {
    "pair": {
      "id": "src/aggregation.ts#groupBySize",
      "name": "groupBySize",
      "old": {
        "path": "src/aggregation.ts",
        "exportName": "groupBySize"
      },
      "new": {
        "path": "src/aggregation.ts",
        "exportName": "groupBySize"
      },
      "tier": 1,
      "async": false,
      "params": [
        {
          "name": "rows",
          "shape": {
            "kind": "array",
            "element": {
              "kind": "object",
              "fields": [
                {
                  "name": "name",
                  "shape": {
                    "kind": "string"
                  },
                  "optional": false
                },
                {
                  "name": "size",
                  "shape": {
                    "kind": "number"
                  },
                  "optional": false
                }
              ]
            }
          },
          "optional": false,
          "typeText": "Row[]"
        }
      ],
      "oldText": "export function groupBySize(rows: Row[]): { size: number; names: string[] }[] {\n  const groups: Record<string, string[]> = {};\n  for (const row of rows) (groups[String(row.size)] ??= []).push(row.name);\n  return Object.entries(groups).map(([size, names]) => ({ size: Number(size), names }));\n}",
      "newText": "export function groupBySize(rows: Row[]): { size: number; names: string[] }[] {\n  const groups = new Map<number, string[]>();\n  for (const row of rows) groups.set(row.size, [...(groups.get(row.size) ?? []), row.name]);\n  return [...groups].map(([size, names]) => ({ size, names }));\n}",
      "literals": {
        "numbers": [],
        "strings": []
      }
    },
    "report": {
      "functionId": "src/aggregation.ts#groupBySize",
      "status": "ran",
      "inputsRun": 1715,
      "agreed": 1186,
      "groups": [
        {
          "id": "c2aaf3a6",
          "functionId": "src/aggregation.ts#groupBySize",
          "kind": "order-changed",
          "path": "$",
          "count": 529,
          "minimal": {
            "args": [
              [
                {
                  "name": "",
                  "size": 0.01
                },
                {
                  "name": "",
                  "size": 0
                }
              ]
            ],
            "old": {
              "kind": "return",
              "value": [
                {
                  "names": [
                    ""
                  ],
                  "size": 0
                },
                {
                  "names": [
                    ""
                  ],
                  "size": 0.01
                }
              ]
            },
            "new": {
              "kind": "return",
              "value": [
                {
                  "names": [
                    ""
                  ],
                  "size": 0.01
                },
                {
                  "names": [
                    ""
                  ],
                  "size": 0
                }
              ]
            },
            "specIds": [
              "rows:type0"
            ]
          },
          "examples": [
            {
              "args": [
                [
                  {
                    "name": "nL",
                    "size": -225.01
                  },
                  {
                    "name": "PFGJ37|r2",
                    "size": 78.46
                  },
                  {
                    "name": "og_\t",
                    "size": -1.612
                  },
                  {
                    "name": "a;Wi",
                    "size": -241.43
                  },
                  {
                    "name": "iN\"% ;",
                    "size": 145
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "iN\"% ;"
                    ],
                    "size": 145
                  },
                  {
                    "names": [
                      "nL"
                    ],
                    "size": -225.01
                  },
                  {
                    "names": [
                      "PFGJ37|r2"
                    ],
                    "size": 78.46
                  },
                  {
                    "names": [
                      "og_\t"
                    ],
                    "size": -1.612
                  },
                  {
                    "names": [
                      "a;Wi"
                    ],
                    "size": -241.43
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "nL"
                    ],
                    "size": -225.01
                  },
                  {
                    "names": [
                      "PFGJ37|r2"
                    ],
                    "size": 78.46
                  },
                  {
                    "names": [
                      "og_\t"
                    ],
                    "size": -1.612
                  },
                  {
                    "names": [
                      "a;Wi"
                    ],
                    "size": -241.43
                  },
                  {
                    "names": [
                      "iN\"% ;"
                    ],
                    "size": 145
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "gzuuu",
                    "size": -138.02
                  },
                  {
                    "name": "\nCRL%bh",
                    "size": 0.995
                  },
                  {
                    "name": "Y6gJ?kb{H",
                    "size": 0.997
                  },
                  {
                    "name": "}d!pf;h",
                    "size": -3
                  },
                  {
                    "name": "[<#rVn",
                    "size": 15
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "[<#rVn"
                    ],
                    "size": 15
                  },
                  {
                    "names": [
                      "gzuuu"
                    ],
                    "size": -138.02
                  },
                  {
                    "names": [
                      "\nCRL%bh"
                    ],
                    "size": 0.995
                  },
                  {
                    "names": [
                      "Y6gJ?kb{H"
                    ],
                    "size": 0.997
                  },
                  {
                    "names": [
                      "}d!pf;h"
                    ],
                    "size": -3
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "gzuuu"
                    ],
                    "size": -138.02
                  },
                  {
                    "names": [
                      "\nCRL%bh"
                    ],
                    "size": 0.995
                  },
                  {
                    "names": [
                      "Y6gJ?kb{H"
                    ],
                    "size": 0.997
                  },
                  {
                    "names": [
                      "}d!pf;h"
                    ],
                    "size": -3
                  },
                  {
                    "names": [
                      "[<#rVn"
                    ],
                    "size": 15
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "2H|roPH5日",
                    "size": 735.35
                  },
                  {
                    "name": "}b>9chR",
                    "size": 93
                  },
                  {
                    "name": "s\nG@K",
                    "size": 94.27
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "}b>9chR"
                    ],
                    "size": 93
                  },
                  {
                    "names": [
                      "2H|roPH5日"
                    ],
                    "size": 735.35
                  },
                  {
                    "names": [
                      "s\nG@K"
                    ],
                    "size": 94.27
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "2H|roPH5日"
                    ],
                    "size": 735.35
                  },
                  {
                    "names": [
                      "}b>9chR"
                    ],
                    "size": 93
                  },
                  {
                    "names": [
                      "s\nG@K"
                    ],
                    "size": 94.27
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "",
                    "size": 0.112
                  },
                  {
                    "name": "?c;Lq",
                    "size": 0.244
                  },
                  {
                    "name": "S=}?!x;0V",
                    "size": -0.961
                  },
                  {
                    "name": "FBf3V",
                    "size": -27
                  },
                  {
                    "name": "_,6",
                    "size": 16
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "_,6"
                    ],
                    "size": 16
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 0.112
                  },
                  {
                    "names": [
                      "?c;Lq"
                    ],
                    "size": 0.244
                  },
                  {
                    "names": [
                      "S=}?!x;0V"
                    ],
                    "size": -0.961
                  },
                  {
                    "names": [
                      "FBf3V"
                    ],
                    "size": -27
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      ""
                    ],
                    "size": 0.112
                  },
                  {
                    "names": [
                      "?c;Lq"
                    ],
                    "size": 0.244
                  },
                  {
                    "names": [
                      "S=}?!x;0V"
                    ],
                    "size": -0.961
                  },
                  {
                    "names": [
                      "FBf3V"
                    ],
                    "size": -27
                  },
                  {
                    "names": [
                      "_,6"
                    ],
                    "size": 16
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "ZZ+2",
                    "size": 30
                  },
                  {
                    "name": "b'oTN4QI",
                    "size": 1.115
                  },
                  {
                    "name": "4!Fkxc\tu",
                    "size": 486.17
                  },
                  {
                    "name": "",
                    "size": 99
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "ZZ+2"
                    ],
                    "size": 30
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 99
                  },
                  {
                    "names": [
                      "b'oTN4QI"
                    ],
                    "size": 1.115
                  },
                  {
                    "names": [
                      "4!Fkxc\tu"
                    ],
                    "size": 486.17
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "ZZ+2"
                    ],
                    "size": 30
                  },
                  {
                    "names": [
                      "b'oTN4QI"
                    ],
                    "size": 1.115
                  },
                  {
                    "names": [
                      "4!Fkxc\tu"
                    ],
                    "size": 486.17
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 99
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "cCJH+",
                    "size": 598.07
                  },
                  {
                    "name": "x,",
                    "size": 63
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "x,"
                    ],
                    "size": 63
                  },
                  {
                    "names": [
                      "cCJH+"
                    ],
                    "size": 598.07
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "cCJH+"
                    ],
                    "size": 598.07
                  },
                  {
                    "names": [
                      "x,"
                    ],
                    "size": 63
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "D6",
                    "size": 18
                  },
                  {
                    "name": "t😀é~A`P",
                    "size": 2
                  },
                  {
                    "name": "",
                    "size": 41
                  },
                  {
                    "name": "",
                    "size": 0.614
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "t😀é~A`P"
                    ],
                    "size": 2
                  },
                  {
                    "names": [
                      "D6"
                    ],
                    "size": 18
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 41
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 0.614
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "D6"
                    ],
                    "size": 18
                  },
                  {
                    "names": [
                      "t😀é~A`P"
                    ],
                    "size": 2
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 41
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 0.614
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "Z5pdpB+bp",
                    "size": 0.629
                  },
                  {
                    "name": "5*i6*_r>",
                    "size": 1.316
                  },
                  {
                    "name": "f\\;`7$xaß",
                    "size": 25
                  },
                  {
                    "name": "y",
                    "size": -962.47
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "f\\;`7$xaß"
                    ],
                    "size": 25
                  },
                  {
                    "names": [
                      "Z5pdpB+bp"
                    ],
                    "size": 0.629
                  },
                  {
                    "names": [
                      "5*i6*_r>"
                    ],
                    "size": 1.316
                  },
                  {
                    "names": [
                      "y"
                    ],
                    "size": -962.47
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "Z5pdpB+bp"
                    ],
                    "size": 0.629
                  },
                  {
                    "names": [
                      "5*i6*_r>"
                    ],
                    "size": 1.316
                  },
                  {
                    "names": [
                      "f\\;`7$xaß"
                    ],
                    "size": 25
                  },
                  {
                    "names": [
                      "y"
                    ],
                    "size": -962.47
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "!q'T=~",
                    "size": -0.669
                  },
                  {
                    "name": ":[ 日*S",
                    "size": 74
                  },
                  {
                    "name": "-6'a9jel",
                    "size": -0.768
                  },
                  {
                    "name": "CKéoßéfl",
                    "size": -852.55
                  },
                  {
                    "name": "\ty?;aFJs",
                    "size": 54
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "\ty?;aFJs"
                    ],
                    "size": 54
                  },
                  {
                    "names": [
                      ":[ 日*S"
                    ],
                    "size": 74
                  },
                  {
                    "names": [
                      "!q'T=~"
                    ],
                    "size": -0.669
                  },
                  {
                    "names": [
                      "-6'a9jel"
                    ],
                    "size": -0.768
                  },
                  {
                    "names": [
                      "CKéoßéfl"
                    ],
                    "size": -852.55
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "!q'T=~"
                    ],
                    "size": -0.669
                  },
                  {
                    "names": [
                      ":[ 日*S"
                    ],
                    "size": 74
                  },
                  {
                    "names": [
                      "-6'a9jel"
                    ],
                    "size": -0.768
                  },
                  {
                    "names": [
                      "CKéoßéfl"
                    ],
                    "size": -852.55
                  },
                  {
                    "names": [
                      "\ty?;aFJs"
                    ],
                    "size": 54
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "m*w):",
                    "size": -100
                  },
                  {
                    "name": "7日8",
                    "size": 7
                  },
                  {
                    "name": "",
                    "size": 692.89
                  },
                  {
                    "name": "6",
                    "size": 1.185
                  },
                  {
                    "name": "zwG?_",
                    "size": -0.186
                  },
                  {
                    "name": "V😀sding*jN",
                    "size": 946.93
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "7日8"
                    ],
                    "size": 7
                  },
                  {
                    "names": [
                      "m*w):"
                    ],
                    "size": -100
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 692.89
                  },
                  {
                    "names": [
                      "6"
                    ],
                    "size": 1.185
                  },
                  {
                    "names": [
                      "zwG?_"
                    ],
                    "size": -0.186
                  },
                  {
                    "names": [
                      "V😀sding*jN"
                    ],
                    "size": 946.93
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "m*w):"
                    ],
                    "size": -100
                  },
                  {
                    "names": [
                      "7日8"
                    ],
                    "size": 7
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 692.89
                  },
                  {
                    "names": [
                      "6"
                    ],
                    "size": 1.185
                  },
                  {
                    "names": [
                      "zwG?_"
                    ],
                    "size": -0.186
                  },
                  {
                    "names": [
                      "V😀sding*jN"
                    ],
                    "size": 946.93
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "$%",
                    "size": 1.648
                  },
                  {
                    "name": "o",
                    "size": 0
                  },
                  {
                    "name": "?= v",
                    "size": 738.95
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "o"
                    ],
                    "size": 0
                  },
                  {
                    "names": [
                      "$%"
                    ],
                    "size": 1.648
                  },
                  {
                    "names": [
                      "?= v"
                    ],
                    "size": 738.95
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "$%"
                    ],
                    "size": 1.648
                  },
                  {
                    "names": [
                      "o"
                    ],
                    "size": 0
                  },
                  {
                    "names": [
                      "?= v"
                    ],
                    "size": 738.95
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "H4 ~U}>S{n",
                    "size": 37
                  },
                  {
                    "name": "d😀|&z!#s",
                    "size": -97
                  },
                  {
                    "name": ">!U7}",
                    "size": 75
                  },
                  {
                    "name": "T47PXEAs",
                    "size": 0.318
                  },
                  {
                    "name": "fkß>Ba",
                    "size": 69.75
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "H4 ~U}>S{n"
                    ],
                    "size": 37
                  },
                  {
                    "names": [
                      ">!U7}"
                    ],
                    "size": 75
                  },
                  {
                    "names": [
                      "d😀|&z!#s"
                    ],
                    "size": -97
                  },
                  {
                    "names": [
                      "T47PXEAs"
                    ],
                    "size": 0.318
                  },
                  {
                    "names": [
                      "fkß>Ba"
                    ],
                    "size": 69.75
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "H4 ~U}>S{n"
                    ],
                    "size": 37
                  },
                  {
                    "names": [
                      "d😀|&z!#s"
                    ],
                    "size": -97
                  },
                  {
                    "names": [
                      ">!U7}"
                    ],
                    "size": 75
                  },
                  {
                    "names": [
                      "T47PXEAs"
                    ],
                    "size": 0.318
                  },
                  {
                    "names": [
                      "fkß>Ba"
                    ],
                    "size": 69.75
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "r\\(%éZF_YY",
                    "size": -0.879
                  },
                  {
                    "name": "]$Jo%QrPb ",
                    "size": 1
                  },
                  {
                    "name": "m~59\tr",
                    "size": 386.88
                  },
                  {
                    "name": "\\",
                    "size": -1.01
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "]$Jo%QrPb "
                    ],
                    "size": 1
                  },
                  {
                    "names": [
                      "r\\(%éZF_YY"
                    ],
                    "size": -0.879
                  },
                  {
                    "names": [
                      "m~59\tr"
                    ],
                    "size": 386.88
                  },
                  {
                    "names": [
                      "\\"
                    ],
                    "size": -1.01
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "r\\(%éZF_YY"
                    ],
                    "size": -0.879
                  },
                  {
                    "names": [
                      "]$Jo%QrPb "
                    ],
                    "size": 1
                  },
                  {
                    "names": [
                      "m~59\tr"
                    ],
                    "size": 386.88
                  },
                  {
                    "names": [
                      "\\"
                    ],
                    "size": -1.01
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "",
                    "size": -1.96
                  },
                  {
                    "name": "*c'jNv",
                    "size": -63
                  },
                  {
                    "name": "Ia'Wbo9-",
                    "size": 8
                  },
                  {
                    "name": "L",
                    "size": -94
                  },
                  {
                    "name": "éME2",
                    "size": 0.102
                  },
                  {
                    "name": "Tht5k\"Z4",
                    "size": 78.64
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "Ia'Wbo9-"
                    ],
                    "size": 8
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": -1.96
                  },
                  {
                    "names": [
                      "*c'jNv"
                    ],
                    "size": -63
                  },
                  {
                    "names": [
                      "L"
                    ],
                    "size": -94
                  },
                  {
                    "names": [
                      "éME2"
                    ],
                    "size": 0.102
                  },
                  {
                    "names": [
                      "Tht5k\"Z4"
                    ],
                    "size": 78.64
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      ""
                    ],
                    "size": -1.96
                  },
                  {
                    "names": [
                      "*c'jNv"
                    ],
                    "size": -63
                  },
                  {
                    "names": [
                      "Ia'Wbo9-"
                    ],
                    "size": 8
                  },
                  {
                    "names": [
                      "L"
                    ],
                    "size": -94
                  },
                  {
                    "names": [
                      "éME2"
                    ],
                    "size": 0.102
                  },
                  {
                    "names": [
                      "Tht5k\"Z4"
                    ],
                    "size": 78.64
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "",
                    "size": 764.67
                  },
                  {
                    "name": "C",
                    "size": -86
                  },
                  {
                    "name": "Q0=s",
                    "size": 29
                  },
                  {
                    "name": "Jvch",
                    "size": -0.312
                  },
                  {
                    "name": "",
                    "size": -529.33
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "Q0=s"
                    ],
                    "size": 29
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 764.67
                  },
                  {
                    "names": [
                      "C"
                    ],
                    "size": -86
                  },
                  {
                    "names": [
                      "Jvch"
                    ],
                    "size": -0.312
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": -529.33
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      ""
                    ],
                    "size": 764.67
                  },
                  {
                    "names": [
                      "C"
                    ],
                    "size": -86
                  },
                  {
                    "names": [
                      "Q0=s"
                    ],
                    "size": 29
                  },
                  {
                    "names": [
                      "Jvch"
                    ],
                    "size": -0.312
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": -529.33
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "8}",
                    "size": 0.1
                  },
                  {
                    "name": "",
                    "size": 94
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      ""
                    ],
                    "size": 94
                  },
                  {
                    "names": [
                      "8}"
                    ],
                    "size": 0.1
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "8}"
                    ],
                    "size": 0.1
                  },
                  {
                    "names": [
                      ""
                    ],
                    "size": 94
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "#",
                    "size": -627.03
                  },
                  {
                    "name": "*D8J+j;Yv",
                    "size": 39
                  },
                  {
                    "name": "5mXUK6",
                    "size": -225.87
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "*D8J+j;Yv"
                    ],
                    "size": 39
                  },
                  {
                    "names": [
                      "#"
                    ],
                    "size": -627.03
                  },
                  {
                    "names": [
                      "5mXUK6"
                    ],
                    "size": -225.87
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "#"
                    ],
                    "size": -627.03
                  },
                  {
                    "names": [
                      "*D8J+j;Yv"
                    ],
                    "size": 39
                  },
                  {
                    "names": [
                      "5mXUK6"
                    ],
                    "size": -225.87
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "😀JTOs",
                    "size": 0.907
                  },
                  {
                    "name": "S(b\tO\n'",
                    "size": 1.438
                  },
                  {
                    "name": "}ggiX:?6\\",
                    "size": 32
                  },
                  {
                    "name": "e,9{na",
                    "size": -522.72
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "}ggiX:?6\\"
                    ],
                    "size": 32
                  },
                  {
                    "names": [
                      "😀JTOs"
                    ],
                    "size": 0.907
                  },
                  {
                    "names": [
                      "S(b\tO\n'"
                    ],
                    "size": 1.438
                  },
                  {
                    "names": [
                      "e,9{na"
                    ],
                    "size": -522.72
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "😀JTOs"
                    ],
                    "size": 0.907
                  },
                  {
                    "names": [
                      "S(b\tO\n'"
                    ],
                    "size": 1.438
                  },
                  {
                    "names": [
                      "}ggiX:?6\\"
                    ],
                    "size": 32
                  },
                  {
                    "names": [
                      "e,9{na"
                    ],
                    "size": -522.72
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": "Ja9scdy",
                    "size": 744.07
                  },
                  {
                    "name": "uD-md",
                    "size": 0.421
                  },
                  {
                    "name": "\n#`!",
                    "size": 988.12
                  },
                  {
                    "name": "Oo0q4R.C",
                    "size": -642.57
                  },
                  {
                    "name": "GL^!h😀[$y",
                    "size": 77
                  },
                  {
                    "name": "w?U\\/",
                    "size": 163.79
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "GL^!h😀[$y"
                    ],
                    "size": 77
                  },
                  {
                    "names": [
                      "Ja9scdy"
                    ],
                    "size": 744.07
                  },
                  {
                    "names": [
                      "uD-md"
                    ],
                    "size": 0.421
                  },
                  {
                    "names": [
                      "\n#`!"
                    ],
                    "size": 988.12
                  },
                  {
                    "names": [
                      "Oo0q4R.C"
                    ],
                    "size": -642.57
                  },
                  {
                    "names": [
                      "w?U\\/"
                    ],
                    "size": 163.79
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "Ja9scdy"
                    ],
                    "size": 744.07
                  },
                  {
                    "names": [
                      "uD-md"
                    ],
                    "size": 0.421
                  },
                  {
                    "names": [
                      "\n#`!"
                    ],
                    "size": 988.12
                  },
                  {
                    "names": [
                      "Oo0q4R.C"
                    ],
                    "size": -642.57
                  },
                  {
                    "names": [
                      "GL^!h😀[$y"
                    ],
                    "size": 77
                  },
                  {
                    "names": [
                      "w?U\\/"
                    ],
                    "size": 163.79
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            },
            {
              "args": [
                [
                  {
                    "name": ")YA~ABGR{I",
                    "size": 0.976
                  },
                  {
                    "name": "{wN_UN",
                    "size": 0
                  }
                ]
              ],
              "old": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      "{wN_UN"
                    ],
                    "size": 0
                  },
                  {
                    "names": [
                      ")YA~ABGR{I"
                    ],
                    "size": 0.976
                  }
                ]
              },
              "new": {
                "kind": "return",
                "value": [
                  {
                    "names": [
                      ")YA~ABGR{I"
                    ],
                    "size": 0.976
                  },
                  {
                    "names": [
                      "{wN_UN"
                    ],
                    "size": 0
                  }
                ]
              },
              "specIds": [
                "rows:type0"
              ]
            }
          ],
          "holds": []
        }
      ],
      "env": {
        "timeZone": "Europe/Kyiv",
        "locale": "en-US",
        "frozenNow": 1797000000000
      },
      "seed": 3874316967,
      "ms": 331
    }
  },
  "date": {
    "pair": {
      "id": "src/dates.ts#parseDay",
      "name": "parseDay",
      "old": {
        "path": "src/dates.ts",
        "exportName": "parseDay"
      },
      "new": {
        "path": "src/dates.ts",
        "exportName": "parseDay"
      },
      "tier": 1,
      "async": false,
      "params": [
        {
          "name": "text",
          "shape": {
            "kind": "string"
          },
          "optional": false,
          "typeText": "string"
        }
      ],
      "oldText": "export function parseDay(text: string): Date {\n  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);\n  if (match === null) return new Date(Number.NaN);\n  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];\n  const date = new Date(Date.UTC(year, month - 1, day));\n  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : new Date(Number.NaN);\n}",
      "newText": "export function parseDay(text: string): Date {\n  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);\n  if (match === null) return new Date(Number.NaN);\n  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));\n}",
      "literals": {
        "numbers": [
          1,
          2,
          3
        ],
        "strings": [
          "^(\\d{4})-(\\d{2})-(\\d{2})$"
        ]
      }
    },
    "report": {
      "functionId": "src/dates.ts#parseDay",
      "status": "ran",
      "inputsRun": 1197,
      "agreed": 1195,
      "groups": [
        {
          "id": "7360d438",
          "functionId": "src/dates.ts#parseDay",
          "kind": "value-changed",
          "path": "$",
          "count": 2,
          "minimal": {
            "args": [
              "2024-04-31"
            ],
            "old": {
              "kind": "return",
              "value": {
                "$": "date",
                "iso": null
              }
            },
            "new": {
              "kind": "return",
              "value": {
                "$": "date",
                "iso": "2024-05-01T00:00:00.000Z"
              }
            },
            "specIds": [
              "text:model0"
            ]
          },
          "examples": [
            {
              "args": [
                "2024-04-31"
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "date",
                  "iso": null
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "date",
                  "iso": "2024-05-01T00:00:00.000Z"
                }
              },
              "specIds": [
                "text:model0"
              ]
            },
            {
              "args": [
                "2024-02-30"
              ],
              "old": {
                "kind": "return",
                "value": {
                  "$": "date",
                  "iso": null
                }
              },
              "new": {
                "kind": "return",
                "value": {
                  "$": "date",
                  "iso": "2024-03-01T00:00:00.000Z"
                }
              },
              "specIds": [
                "text:model0"
              ]
            }
          ],
          "holds": []
        }
      ],
      "env": {
        "timeZone": "Europe/Kyiv",
        "locale": "en-US",
        "frozenNow": 1797000000000
      },
      "seed": 2811120324,
      "ms": 32
    }
  }
};
