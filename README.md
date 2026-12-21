# 🔮 PromptForge – AI-Powered Developer Toolkit

PromptForge is a modern web-based toolkit designed to **boost developer productivity** with AI-powered utilities. It provides smart, context-aware tools such as **code explanation**, **bug fixing**, and **regex generation**, all inside a clean and responsive interface.

Built using the **MERN stack**, integrated with free AI models through **OpenRouter**, and secured with **JWT-based authentication**, PromptForge helps developers supercharge their workflows effortlessly.

---

## 🚀 Features

* 🧠 **Code Explainer** – Understand any code instantly using AI.
* 🐛 **Bug Fixer** – Paste buggy code and get one-click fixes with explanations.
* 🔍 **Regex Generator** – Generate complex regex patterns with natural language.
* 👤 **User Dashboard** – Manage sessions, saved prompts, and personal profile.
* 🔐 **JWT Authentication** – Secure access with login, registration, and protected routes.
* 🛡️ **Two-Factor Authentication** – Optional codes from any authenticator app.
* 🧰 **12 AI Tools** – Also refactoring, documentation, code review, unit tests, SQL and more.

---

## 🛠️ Tech Stack

| Category         | Technologies Used                                                           |
| ---------------- | --------------------------------------------------------------------------- |
| Frontend         | `Next.js`, `React`, `TypeScript`, `TailwindCSS`                             |
| Backend          | `Express.js`, `Node.js`, `MongoDB`, `Mongoose`                              |
| Authentication   | `JWT`, `bcrypt`, authenticator app 2FA                                      |
| AI Integration   | `OpenRouter` (free models)                                                  |
| State Management | `Context API`                                                               |
| Styling          | `Tailwind CSS`, `Responsive Design`                                         |
| Deployment       | **Frontend**: Vercel<br>**Backend**: Vercel<br>**Database**: MongoDB Atlas |

---

## 📁 Project Structure (Simplified)

```
PromptForge/
├── client/ (Next.js frontend)
├── server/ (Express backend)
└── README.md
```

---

## 🧪 Installation & Setup

1. **Clone the repo**

   ```bash
   git clone https://github.com/aliBenhenia/PromptForge.git
   cd PromptForge
   ```

2. **Setup the backend**

   ```bash
   cd server
   npm install
   npm run dev
   ```

3. **Setup the frontend**

   ```bash
   cd client
   npm install
   npm run dev
   ```

4. **Set environment variables**

   `server/.env`:

   ```env
   MONGODB_URI=your_mongo_connection_string
   OPENROUTER_API_KEY=your_key_here
   ```

   `client/.env.local`:

   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000
   ```

5. **Run the API tests** (needs a local MongoDB):

   ```bash
   cd server
   MONGODB_URI=mongodb://127.0.0.1:27017 npm test
   ```

---

## 🌍 Live Demo

[🔗 Visit PromptForge](https://prompt-forge-six.vercel.app)

---

## 📚 Contributing

Contributions, issues, and feature requests are welcome!
Feel free to fork, open a PR, or submit feedback.

---

## 📜 License

This project is licensed under the **MIT License**.

