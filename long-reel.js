const DOG_JAM_LONG_REEL = {
  "id": "b01e3b0e-4483-58c2-bb00-328be3a7eec6",
  "status": "completed",
  "width": 5,
  "request": {
    "params": {
      "n_qubits": 5,
      "machine": "aer",
      "sample": true,
      "shots": 8192,
      "seed": 26120501,
      "update_method": "spectral",
      "tomography": 0,
      "targets": [
        {
          "qubits": [
            0,
            2
          ],
          "expvals": {
            "XX": 0.4
          }
        },
        null
      ]
    },
    "input_files": {
      "initial_circuit": "8bb70337-dfef-4ace-ba12-1fb687914bb1"
    }
  },
  "settings": {
    "width": 5,
    "pair": [
      0,
      2
    ],
    "axis": "XX",
    "agreement": 70,
    "seed": 26120501,
    "base": "803f17cf-3fd6-54e0-83a7-5a8982d6dbb4"
  },
  "created": 1796510211,
  "job": "e5ae7db2-16b2-4da1-b9a1-ef7f66c116e5",
  "counts": {
    "00000": 512,
    "00001": 333,
    "00010": 116,
    "00011": 83,
    "00100": 111,
    "00101": 248,
    "00110": 842,
    "00111": 345,
    "01000": 187,
    "01001": 169,
    "01010": 127,
    "01011": 14,
    "01100": 489,
    "01101": 118,
    "01110": 45,
    "01111": 36,
    "10000": 401,
    "10001": 3,
    "10010": 469,
    "10011": 50,
    "10100": 7,
    "10101": 343,
    "10110": 100,
    "10111": 338,
    "11000": 28,
    "11001": 300,
    "11010": 402,
    "11011": 907,
    "11100": 170,
    "11101": 485,
    "11110": 73,
    "11111": 341
  },
  "asset": "4d5a0070-0ff0-4bbd-b39e-ad3f317387bc",
  "backend": "aer",
  "warnings": [],
  "comparison": {
    "original": {
      "whole": 0.7595,
      "last": 0.6465,
      "drum": 0.678,
      "bass": 0.6465
    },
    "repeat": {
      "whole": 0.8011,
      "last": 0.6487,
      "drum": 0.6241,
      "bass": 0.6477
    },
    "repeat_job": "b32e705c-07d2-4f00-96b2-cec1a5f6ac11",
    "histories": [
      [
        "0001",
        "0101"
      ],
      [
        "0001",
        "1101"
      ],
      [
        "1000",
        "0100"
      ]
    ],
    "study_jobs": {
      "3ffe082e-a752-4c92-aca7-65b7dd3469f0": "Starting circuit",
      "e5ae7db2-16b2-4da1-b9a1-ef7f66c116e5": "XX · drum I and drum II",
      "b4cc3a80-f106-4ee6-adb2-e0322352b4d0": "XZ · bass I and drum II",
      "a15c1093-b859-4ce2-a48d-dd43e3f4b98d": "ZZ · drum I and bass II",
      "b8184664-57db-4e8a-a15e-cef7d526abb4": "XZ · bass I and drum II · repeat",
      "b32e705c-07d2-4f00-96b2-cec1a5f6ac11": "XX · drum I and drum II · repeat"
    },
    "status": "awaiting listening trial"
  }
};
