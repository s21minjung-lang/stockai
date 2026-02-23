# StockAI Backend 🚀

Node.js + Express + MongoDB 기반 주식 트래커 & AI 추천 백엔드

---

## 📁 프로젝트 구조

```
stockai-backend/
├── src/
│   ├── index.js              # 서버 진입점
│   ├── models/
│   │   └── Trade.js          # 거래 기록 MongoDB 스키마
│   └── routes/
│       ├── trades.js         # 거래 CRUD + CSV 업로드
│       ├── portfolio.js      # 포트폴리오 통계
│       └── ai.js             # Claude AI 채팅 & 추천
├── .env.example              # 환경변수 템플릿
├── railway.json              # Railway 배포 설정
└── package.json
```

---

## ⚡ 로컬 실행

### 1. 의존성 설치
```bash
npm install
```

### 2. 환경변수 설정
```bash
cp .env.example .env
# .env 파일 열고 아래 값 입력:
```

| 변수 | 설명 | 예시 |
|------|------|------|
| `MONGODB_URI` | MongoDB 연결 URI | `mongodb://localhost:27017/stockai` |
| `ANTHROPIC_API_KEY` | Anthropic API 키 | `sk-ant-xxx...` |
| `PORT` | 서버 포트 | `3001` |
| `FRONTEND_URL` | 프론트 도메인 (CORS) | `http://localhost:5500` |

### 3. 서버 실행
```bash
# 개발 모드 (자동 재시작)
npm run dev

# 프로덕션
npm start
```

서버 확인: http://localhost:3001/health

---

## 🚂 Railway 배포 (무료)

### 1단계 - GitHub에 코드 올리기
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_ID/stockai-backend.git
git push -u origin main
```

### 2단계 - Railway 프로젝트 생성
1. https://railway.app 접속 → GitHub 로그인
2. **New Project** → **Deploy from GitHub repo** → 저장소 선택
3. **Add Service** → **MongoDB** 추가 (자동으로 `MONGODB_URI` 설정됨)

### 3단계 - 환경변수 설정
Railway 대시보드 → 서비스 선택 → **Variables** 탭:
```
ANTHROPIC_API_KEY = sk-ant-xxxxx
FRONTEND_URL      = https://your-frontend-url.com
NODE_ENV          = production
```

### 4단계 - 배포 확인
Railway가 자동으로 빌드 & 배포합니다.
도메인은 **Settings → Domains**에서 확인 가능.

---

## 📡 API 엔드포인트

### 거래 기록

| 메서드 | 경로 | 설명 |
|--------|------|------|
| `GET` | `/api/trades` | 거래 목록 조회 |
| `POST` | `/api/trades` | 거래 추가 |
| `PUT` | `/api/trades/:id` | 거래 수정 |
| `DELETE` | `/api/trades/:id` | 거래 삭제 |
| `POST` | `/api/trades/upload` | CSV 파일 업로드 |

**GET 쿼리 파라미터:**
```
?ticker=005930&type=buy&from=2025-01-01&to=2025-12-31&page=1&limit=20
```

**POST body 예시:**
```json
{
  "ticker": "005930",
  "name": "삼성전자",
  "type": "buy",
  "qty": 10,
  "price": 72000,
  "date": "2025-02-23",
  "memo": "HBM 기대감으로 매수",
  "fee": 360
}
```

### 포트폴리오

| 메서드 | 경로 | 설명 |
|--------|------|------|
| `GET` | `/api/portfolio/stats` | 전체 통계 요약 |
| `GET` | `/api/portfolio/by-ticker` | 종목별 수익 분석 |

### AI

| 메서드 | 경로 | 설명 |
|--------|------|------|
| `POST` | `/api/ai/chat` | AI 채팅 상담 |
| `GET` | `/api/ai/recommendations` | AI 종목 추천 |

**POST /api/ai/chat body:**
```json
{
  "messages": [
    { "role": "user", "content": "내 포트폴리오 분석해줘" }
  ]
}
```

### CSV 업로드 형식
```csv
ticker,name,type,qty,price,date,memo
005930,삼성전자,buy,10,72000,2025-02-01,HBM 기대감
000660,SK하이닉스,buy,5,198000,2025-02-10,AI 반도체 강세
005930,삼성전자,sell,5,75000,2025-02-20,단기 수익 실현
```

---

## 🔗 프론트엔드 연동

프론트엔드 HTML 파일에서 API URL을 환경에 맞게 변경하세요:

```javascript
// 로컬 개발
const API_BASE = 'http://localhost:3001/api';

// Railway 배포 후
const API_BASE = 'https://your-app.railway.app/api';
```

---

## 🛡️ 보안 기능

- **Helmet**: HTTP 보안 헤더 자동 설정
- **CORS**: 허용된 도메인만 접근 가능
- **Rate Limiting**: 분당 100요청 제한
- **파일 크기 제한**: CSV 최대 10MB

---

> ⚠️ 본 서비스의 AI 추천은 참고용이며, 투자 최종 결정은 본인 책임입니다.
