# 🖼️ Memory Wall 2.0

**A Full-Stack Memory Management Platform**

Memory Wall 2.0 is a web application that allows users to preserve, organize, and revisit their precious memories in one place. Users can create albums, upload photos, manage memories, and build their own personal digital memory wall.

🌐 **Live Demo:** https://memorywall2.netlify.app

---

## ✨ Features

- 🔐 **User Authentication** – Secure registration and login using JWT.
- 📸 **Memory Upload** – Upload and store photos securely.
- 📚 **Album Management** – Create and organize memories into albums.
- ✏️ **Edit Memories** – Update existing memory details and replace photos.
- 🗑️ **Delete Memories** – Remove memories you no longer need.
- 🖼️ **Gallery View** – View and explore your uploaded memories.
- ☁️ **Cloud Image Storage** – Images are stored using Cloudinary.
- 📱 **Responsive Interface** – Designed for different screen sizes.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas |
| Authentication | JWT |
| Image Storage | Cloudinary |
| Deployment | Netlify, Render |
| Version Control | Git & GitHub |

## 🏗️ Project Architecture

```text
Memory-Wall/
│
├── backend/
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── config/
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── css/
│   ├── js/
│   ├── assets/
│   └── index.html
│
├── legacy-v1/
├── .gitignore
└── README.md
```

*Folder names may vary depending on the current project structure.*

## ⚙️ Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/nitindohare987-blip/Memory-wall.git
```

### 2. Navigate to the project

```bash
cd Memory-wall
```

### 3. Set up the backend

```bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `backend` folder:

```env
PORT=5000
NODE_ENV=development

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d

CLOUDINARY_CLOUD_NAME=your_cloudinary_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

CORS_ORIGIN=http://localhost:5500
```

Replace the placeholder values with your own credentials. Never upload your `.env` file to GitHub.

### 5. Start the backend

```bash
npm start
```

### 6. Run the frontend

Open the frontend using VS Code Live Server or another static development server.

## ☁️ Deployment

The application is deployed using:

- **Frontend:** Netlify
- **Backend:** Render
- **Database:** MongoDB Atlas
- **Image Storage:** Cloudinary

## 🔒 Security

- JWT-based authentication.
- Environment variables for sensitive credentials.
- User-specific memory management.
- Protected operations for editing and deleting memories.

## 🎯 Project Objective

The objective of Memory Wall 2.0 is to create a simple and accessible digital platform where users can preserve their personal experiences, organize photographs, and revisit meaningful moments.

##Actual Screenshots of website
<img width="1896" height="965" alt="Screenshot 2026-12-26 213407" src="https://github.com/user-attachments/assets/ce4423a4-db2c-4c95-8d8f-4e1451ff0aad" />
<img width="1866" height="846" alt="Screenshot 2026-12-26 213413" src="https://github.com/user-attachments/assets/40fac3d4-1126-41cf-89f7-b4b2fd067381" />

<img width="1595" height="827" alt="image" src="https://github.com/user-attachments/assets/be178e66-e92b-443b-ab87-5b2c41558973" />
<img width="1895" height="880" alt="Screenshot 2026-12-26 213353" src="https://github.com/user-attachments/assets/853029ae-d2c4-400a-b42d-480fbd3b3c41" />

## 👨‍💻 Developer

**Nitin Dohare**

Information Technology Student | Full Stack Developer

- GitHub: https://github.com/nitindohare987-blip
- Project Repository: https://github.com/nitindohare987-blip/Memory-wall

---

⭐ If you find this project interesting, consider giving it a star!
