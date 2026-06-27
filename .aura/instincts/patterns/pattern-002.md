---
id: pattern-002
category: deploy
language: typescript
score: 50
tags: [deploy, typescript]
---

## 컨텍스트
파일: group-code.ts (Write 완료)

## 핵심 코드
```typescript
const COLORS = ['BLUE', 'GREEN', 'RED', 'ORANGE', 'YELLOW', 'PURPLE', 'WHITE'];
const SHAPES = ['CIRCLE', 'STAR', 'TRIANGLE', 'SQUARE', 'DIAMOND', 'LOTUS', 'WHEEL'];

export function generateGroupCode(): string {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  const number = String(Math.floor(Math.random() * 900) + 100); // 100–999
  return `${color}-${shape}-${number}`;
}

export function assignReunionNode(language: string, hasChildren: boolean, hasElderly: boolean): string {
  // Priority: medical/police nodes for vulnerable, language-matched nodes for others
  const languageNodeMap: Record<string, string> = {
    'Telugu': 'GREEN-TOWER-1',
    'Tamil': 'GREEN-TOWER-1',
    'Marathi': 'GREEN-TOWER-2',
    'Gujarati': 'GREEN-TOWER-2',
    'Bengali': 'BLUE-POST-1',
    'Kannada': 'BLUE-POST-2',
    'Urdu': 'RED-CAMP-2',
    'Rajasthani': 'ORANGE-HUB-1',
  };

  if (hasChildren) return 'RED-CAMP-2'; // Police hub for children
  if (hasElderly) return 'RED-CAMP-1'; // Medical hub for elderly
  return languageNodeMap[language] ?? 'GREEN-TOWER-1'; // Default
}

```

## 태그
- deploy
- typescript