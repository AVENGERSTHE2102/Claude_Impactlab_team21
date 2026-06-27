---
id: pattern-010
category: general
language: unknown
score: 50
tags: []
---

## 컨텍스트
파일: .eslintrc.json (Edit 완료)

## 핵심 코드
```unknown
{
  "extends": ["next/core-web-vitals", "next/typescript"],
  "rules": {
    "@typescript-eslint/no-unused-vars": [
      "error",
      { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_", "ignoreRestSiblings": true }
    ]
  }
}
```

## 태그
