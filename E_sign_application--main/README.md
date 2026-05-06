# E-Sign Application: Project Documentation & Workflow

## 1. Project Overview
The **E-Sign Application** is a full-stack digital signature platform that allows users to upload PDF documents, place signature fields, send them to recipients for signing, and manage the entire document lifecycle with an automated audit trail and AI-driven analysis.

---

## 2. Technology Stack

### **Frontend**
- **Framework:** React 19 (Vite-based)
- **Styling & Icons:** CSS, Lucide-React
- **Animations:** Framer Motion
- **HTTP Client:** Axios
- **PDF Processing:** 
  - `pdf-lib`: For editing and modifying PDF documents (applying signatures).
  - `pdfjs-dist`: For rendering PDF previews on the web canvas.
- **Routing:** React Router DOM v7

### **Backend**
- **Runtime:** Node.js
- **Framework:** Express.js v5
- **Database:** MySQL
- **ORM:** Sequelize
- **Security & Authentication:** 
  - JSON Web Tokens (JWT) for session management.
  - Bcrypt for password hashing.
- **File Handling:** Multer (Memory Storage)
- **Email Communication:** Nodemailer (via SMTP/Gmail)
- **PDF Manipulation:** `pdf-lib` and `pdf-parse`

---

## 3. Infrastructure & Network Configuration

### **Ports**
- **Backend Server:** Port `5000` (Default) , 
- **Frontend Development:** Port `5173` (Vite)
- **Production Proxy:** Nginx (Port `80` / `443` for HTTPS)
- **Database:** Port `3306` (Standard MySQL)

### **Key Environments**
- **Local Testing:** `http://localhost:5000`
- **Production Example:** `http://13.60.185.88`
- **Timezone:** `Asia/Kolkata`

---

## 4. Core Workflow & Lifecycle

The application follows a structured document signing lifecycle:

### **Phase 1: Preparation & Upload**
1. **Authentication:** Users register and log in to the dashboard.
2. **Document Upload:** A user uploads a PDF file. The system stores it in the database and prepares it for field mapping.
3. **AI Extraction:** The **AI Agent** analyzes the document text to identify potential signers, roles, and signing order automatically.

### **Phase 2: Field Mapping**
1. **Drag-and-Drop Editor:** The sender places interactive fields (Signature, Name, Date, Text) on the document preview.
2. **Assigning Signers:** Each field is assigned to a specific signer via their email address.

### **Phase 3: Invitation & Verification**
1. **Notification:** The system sends an email to the signers containing a unique, secure tokenized link.
2. **OTP Security:** When a signer clicks the link, they must request an **OTP (One-Time Password)** sent to their email to verify their identity before viewing the document.

### **Phase 4: Execution (Signing)**
1. **Public View:** Signers can view the document in a secure public route without needing an account.
2. **Electronic Signature:** Signers apply their signature (drawn or typed). The system uses `pdf-lib` to "flatten" the signature onto the PDF coordinates.
3. **Progress Tracking:** The sender can track who has signed and who is pending in real-time.

### **Phase 5: Completion & Audit**
1. **Final PDF:** Once all signers have completed their tasks, the system generates a final signed PDF.
2. **Audit Trail:** Every action (uploaded, viewed, verified, signed) is recorded in the `AuditLogs` table.
3. **Automation Trigger:** The completion event triggers an **n8n webhook** to notify external systems or log the completion.

---

## 5. Main Functionalities

| Feature | Description |
| :--- | :--- |
| **AI Signer Extraction** | Automatically identifies names and emails from document content using GPT-4o. |
| **Multi-Signer Support** | Configurable signing orders and multiple recipients per document. |
| **OTP Verification** | Enhanced security for external signers to ensure identity. |
| **Dashboard** | Unified view of `Sent`, `Inbox`, and `Completed` documents. |
| **Signature Library** | Users can save their own signatures for quick use on future documents. |
| **Audit Logs** | Comprehensive history for legal compliance and tracking. |
| **Responsive UI** | Mobile-friendly design for signing documents on the go. |

---

## 6. Directory Structure Overview
- `/frontend`: React source code, components, and assets.
- `/backend`: Express routes, controllers, models, and services.
- `/backend/routes`: Defines API endpoints (`auth`, `documents`, `signatures`).
- `/backend/models`: Database schema definitions (MySQL/Sequelize).
- `/backend/services`: Logic for AI, Emails, Scheduling, and Workflows.
- `nginx.conf`: Configuration for production deployment.

## Local commands 
Go to the frontend path.
npm install,
npm run dev.


Go to the backend path.
npm install,
npm start.

