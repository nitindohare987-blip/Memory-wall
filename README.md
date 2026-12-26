# Memory Wall 2.0

A full-stack personal digital memory-sharing platform where users can securely save, organize, manage, and share photographs and memorable moments.

> Built with a warm editorial design aesthetic, separate REST API backend and vanilla frontend, MongoDB Atlas persistence, JWT authentication, bcrypt password hashing, and Cloudinary image storage.  
> *(The original localStorage prototype is preserved in `legacy-v1/`.)*

---

## Features

### Authentication & Security
- User registration and login (email or username)
- Password hashing with `bcryptjs` (salted, never returned in API responses)
- JWT authentication (supports both `Authorization: Bearer` header and `httpOnly` cookie)
- Protected API routes and client-side page guards
- Helmet security headers (including strict CSP), CORS allowlist, and rate limiting
- Request validation via `express-validator` and centralized error handling

### Memory Management
- Upload photos directly to **Cloudinary** (memory buffer streaming via Multer, 5MB limit, JPEG/PNG/WebP/GIF, auto quality/format optimization)
- Add title, story/description, location, date captured, category, mood emoji, album, and visibility (`Public` / `Private`)
- Edit memory details or replace the uploaded photo (old Cloudinary asset is automatically cleaned up)
- Delete memories (also deletes associated comments and Cloudinary asset)
- Responsive CSS masonry photo gallery with search, category chips, sorting, pagination, skeleton loaders, empty states, and a full lightbox viewer

### Albums & Organization
- Create and delete albums organized by category
- 3-photo collage album covers generated automatically from recent memories
- Add new uploads directly to an album or assign/remove existing memories
- Deleting an album safely unlinks its memories without deleting any photos

### Social Features
- Public and private visibility enforcement (private memories are strictly owner-only on the server)
- Like and unlike public memories with live count updates
- Add and delete comments (comment authors and memory owners can moderate comments)

### User Dashboard
- Profile information with editable display name, bio, and Cloudinary avatar upload
- Summary metrics: total memories (public vs private), total albums, likes received, and publicly shared count
- Recently uploaded strip and filterable personal memory library (`All` / `Public` / `Private` + search)

---

## Project Structure

```text
memory wall/
├── backend/
│   ├── config/
│   │   ├── cloudinary.js      # Cloudinary config, buffer upload & asset deletion
│   │   └── db.js              # MongoDB Atlas connection via Mongoose
│   ├── controllers/
│   │   ├── albumController.js
│   │   ├── authController.js
│   │   ├── commentController.js
│   │   ├── dashboardController.js
│   │   └── memoryController.js
│   ├── middleware/
│   │   ├── authMiddleware.js      # protect & optionalAuth JWT guards
│   │   ├── errorMiddleware.js     # 404 & centralized error handler
│   │   ├── uploadMiddleware.js    # Multer memory storage + MIME/size checks
│   │   └── validateMiddleware.js  # express-validator error formatter
│   ├── models/
│   │   ├── Album.js
│   │   ├── Comment.js
│   │   ├── Memory.js
│   │   └── User.js
│   ├── routes/
│   │   ├── albumRoutes.js
│   │   ├── authRoutes.js
│   │   ├── commentRoutes.js
│   │   ├── dashboardRoutes.js
│   │   └── memoryRoutes.js
│   ├── utils/
│   │   ├── asyncHandler.js
│   │   ├── generateToken.js
│   │   └── validators.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── assets/
│   │   ├── empty-frame.svg
│   │   └── favicon.svg
│   ├── css/
│   │   ├── albums.css
│   │   ├── auth.css
│   │   ├── dashboard.css
│   │   ├── gallery.css
│   │   └── styles.css
│   ├── js/
│   │   ├── albums.js
│   │   ├── api.js
│   │   ├── auth.js
│   │   ├── config.js
│   │   ├── dashboard.js
│   │   ├── gallery.js
│   │   ├── lightbox.js
│   │   ├── memoryModal.js
│   │   └── ui.js
│   ├── albums.html
│   ├── dashboard.html
│   ├── index.html
│   ├── login.html
│   └── register.html
├── legacy-v1/                 # Original localStorage prototype
├── .gitignore
└── README.md
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js** 18+ and npm
- A free **MongoDB Atlas** cluster ([mongodb.com/atlas](https://www.mongodb.com/atlas))
- A free **Cloudinary** account ([cloudinary.com](https://cloudinary.com/))

### 1. Install Backend Dependencies
```bash
cd backend
npm install
```
*(On Windows PowerShell, if scripts are restricted, run `npm.cmd install`.)*

### 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```bash
cp backend/.env.example backend/.env
```

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/memorywall?retryWrites=true&w=majority
JWT_SECRET=replace-with-a-long-random-secret-at-least-32-chars
JWT_EXPIRES_IN=7d
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
CORS_ORIGIN=http://localhost:5000,http://127.0.0.1:5500,http://localhost:5500,http://localhost:3000
SERVE_FRONTEND=true
```

> **Tip:** Generate a strong `JWT_SECRET` using:
> ```bash
> node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
> ```

### 3. Run the Application
```bash
cd backend
npm run dev
```
Open **http://localhost:5000** in your browser.  
The Express server serves both the REST API (`/api/*`) and the `frontend/` folder in development when `SERVE_FRONTEND=true`.

You can also run the frontend separately (for example using VS Code Live Server on `frontend/index.html` at port `5500`); `frontend/js/config.js` automatically targets `http://localhost:5000/api`.

---

## REST API Reference

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/api/health` | Public | API health, DB connection, and Cloudinary status |
| `POST` | `/api/auth/register` | Public | Register a new account |
| `POST` | `/api/auth/login` | Public | Sign in with email/username & password |
| `POST` | `/api/auth/logout` | Public | Sign out (clears auth cookie) |
| `GET` | `/api/auth/me` | Protected | Get logged-in user profile |
| `PUT` | `/api/auth/profile` | Protected | Update name, bio, or avatar image |
| `GET` | `/api/dashboard` | Protected | Profile, stats, recent memories & albums |
| `GET` | `/api/memories/public` | Public* | Explore public feed (`search`, `category`, `sort`, `page`, `limit`) |
| `GET` | `/api/memories/mine` | Protected | Current user's memories (`visibility`, `album`, `category`, `search`) |
| `GET` | `/api/memories/:id` | Public/Owner | Single memory details (enforces privacy) |
| `POST` | `/api/memories` | Protected | Upload new memory (`multipart/form-data` with `image`) |
| `PUT` | `/api/memories/:id` | Owner | Edit memory or replace photo |
| `DELETE` | `/api/memories/:id` | Owner | Delete memory, comments & Cloudinary asset |
| `POST` | `/api/memories/:id/like` | Protected | Toggle like on public (or own) memory |
| `GET` | `/api/memories/:memoryId/comments` | Public/Owner | List comments for a memory |
| `POST` | `/api/memories/:memoryId/comments` | Protected | Add a comment |
| `DELETE` | `/api/comments/:id` | Author/Owner | Delete a comment |
| `GET` | `/api/albums` | Protected | List user's albums with counts & cover previews |
| `GET` | `/api/albums/:id` | Owner | Get album details and its memories |
| `POST` | `/api/albums` | Protected | Create a new album |
| `PUT` | `/api/albums/:id` | Owner | Update album metadata |
| `DELETE` | `/api/albums/:id` | Owner | Delete album (keeps memories intact) |
| `POST` | `/api/albums/:id/memories` | Owner | Add a memory (`{ memoryId }`) to album |
| `DELETE` | `/api/albums/:id/memories/:memoryId` | Owner | Remove memory from album |

---

## Deployment Notes
- **Backend**: Deploy `backend/` to Render, Railway, or Fly.io. Set all environment variables in the host dashboard and set `SERVE_FRONTEND=false` and `CORS_ORIGIN` to your deployed frontend URL.
- **Frontend**: Deploy `frontend/` to Netlify, Vercel, or GitHub Pages. Define `window.MEMORY_WALL_API_URL = 'https://your-api-url/api'` before loading `js/config.js`.
- **Database**: MongoDB Atlas Network Access must allow your backend host's IP addresses.

---

## License
MIT
