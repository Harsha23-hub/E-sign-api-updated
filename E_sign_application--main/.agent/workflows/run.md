---
description: How to run the E-Signature Tool (Full Stack)
---

To run the new AI-powered version, follow these steps:

### 1. Setup Environment Variables
Open your `.env` file and add your keys:
- `OPENAI_API_KEY`: For AI document analysis.
- `N8N_WEBHOOK_URL`: For workflow orchestration.

### 2. Run in Production Mode (Unified)
This is the recommended way. The backend will serve the high-performance React frontend from the `client/dist` folder.
In your main terminal:
```bash
npm start
```
*Access the app at: **http://localhost:5000***

### 3. Run in Development Mode (Split)
Used if you want to make changes to the React code with hot-reload.
- **Term 1**: `npm start`
- **Term 2**: `npm run client`
*Access the app at: **http://localhost:5173***

---

### Key Commands
- `npm start`: Starts the full unified platform.
- `npm run build --prefix client`: Rebuilds the React UI (run after major UI changes).
- `npm audit fix`: (Wait to fix dependencies if prompted).
