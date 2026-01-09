# File Storage System

A blockchain-backed file storage demo using Hardhat for smart contract development and a React client for the frontend. This guide explains how to set up, configure environment variables, and run the project locally.

## Project Structure
- `client/` — React frontend and Hardhat scripts
- `client/contracts/` — Solidity contracts
- `client/scripts/` — Deployment scripts

## Requirements
- Node.js (v18 recommended; Node v16+ supported)
- npm

## Node Setup (Mise)
If you manage Node.js with Mise, install and activate Node 18:

```bash
# install Node.js 18 via Mise
mise install node@18

# set Node.js 18 as the local/project toolchain
mise use node@18

# regenerate shims so your shell picks up the new version
mise reshim
```

Verify: `node -v` should show v18.x.

## Environment Configuration
This project requires environment variables for the React client and optionally for Hardhat.

- React client (`client/.env`): Create this file before running any commands. You can start from the example provided:
  - Copy `client/.env.example` to `client/.env`
  - Fill in values as needed

Contents:
```
REACT_APP_PINATA_API_KEY=your_pinata_key_here
REACT_APP_PINATA_SECRET_API_KEY=your_pinata_secret_here
REACT_APP_CONTRACT_ADDRESS=0xYourDeployedContractAddress
# Optional overrides (defaults shown)
REACT_APP_PINATA_API_BASE=https://api.pinata.cloud
REACT_APP_PINATA_GATEWAY_BASE=https://gateway.pinata.cloud
```

- Hardhat/server-side (optional, root `.env` if used):
```
API_URL=...
PRIVATE_KEY=...
```

Security notes:
- Do not commit `.env` files containing secrets.
- `.gitignore` already excludes `client/.env` and root `.env`.
- If you accidentally commit a secret, rotate it and consider a history rewrite (BFG or git-filter-repo).

## Installation
Install dependencies for the client:

```bash
cd client
npm install
```

## Local Development
Start the local blockchain and deploy contracts:

```bash
# Terminal 1: start a local Hardhat node
cd client
npx hardhat node

# Terminal 2: deploy to the local chain
cd client
npx hardhat run scripts/deploy.js --network localhost
```

Run the React app:

```bash
cd client
npm start
```

The app opens at http://localhost:3000.

## Notes
- `REACT_APP_*` variables are embedded at build time and readable in the browser. Do not put confidential secrets in client-side envs. Use a server-side proxy if an API key must remain private.

## Contributing
1. Fork the repository
2. Create a feature branch
3. Open a pull request with a clear description of changes

## License
See the `LICENSE` file in the repository root.
