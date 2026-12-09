# Randomfi — Base 데일리 온체인 넘버 아레나

하루에 한 번, 2~3분 투자로 즐기는 **Base 네트워크 기반 데일리 온체인 예측·확률 게임 DApp**입니다.
참여자는 0~99 사이의 숫자와 리스크 티어(Safe / Balanced / Wild)를 선택해 참여하며, 라운드 종료 시 누구나 실행 가능한 온체인 정산(`resolveRound`)으로 당첨 번호가 확정되고, 당첨자는 중개자 없이 즉시 보상(`claimReward`)을 수령할 수 있습니다.

## 프로젝트 구조

```text
randomfi/
├── contracts/                  # Solidity 0.8.24 스마트 컨트랙트 (Hardhat + OpenZeppelin)
│   ├── contracts/RandomfiGame.sol
│   ├── test/RandomfiGame.test.ts
│   └── scripts/deploy.ts
├── frontend/                   # React + Vite + Tailwind + wagmi/viem DApp
└── deploy/
    └── deploy-lightsail.ps1    # Apache 기반 정적 배포 스크립트
```

## 1. 스마트 컨트랙트 테스트 및 Base Sepolia 배포

```powershell
cd contracts
npm install
npx hardhat test
```

Base Sepolia 테스트넷에 배포하려면 `contracts/.env.example`을 `contracts/.env`로 복사한 뒤 `DEPLOYER_PRIVATE_KEY`를 입력하고 실행하세요 (`.env`는 절대 커밋하지 마세요):

```powershell
npm run deploy:base-sepolia
```

배포 후 출력된 컨트랙트 주소를 `frontend/.env`의 `VITE_CONTRACT_ADDRESS`에 입력하면 프론트엔드가 실제 Base Sepolia 컨트랙트와 즉시 연동됩니다.

## 2. 프론트엔드 실행 및 빌드

```powershell
cd frontend
npm install
npm run dev      # 로컬 개발 서버
npm run build    # 프로덕션 정적 빌드 (dist/)
```

> `VITE_CONTRACT_ADDRESS`를 비워두면 **인터랙티브 미리보기 모드**로 동작해 어제 결과 열기, 보상 수령, 오늘 참여, 라운드 마감 정산까지 전체 게임 루프를 바로 체험할 수 있습니다.

## 3. 정적 웹 서버 배포 (`randomfi.io`)

```powershell
.\deploy\deploy-lightsail.ps1 -ServerIp "<SERVER_IP>" -SshUser "admin" -KeyPath ".\your-key.pem"
```
