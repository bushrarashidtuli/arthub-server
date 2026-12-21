# ArtHub – Online Art Marketplace (Server)

ArtHub is a full-stack online art marketplace that connects artists with art lovers and collectors. This repository contains the backend REST API, responsible for authentication, artwork management, purchases, comments, and payment processing.

## Technologies Used

- Node.js
- Express.js
- MongoDB and Mongoose
- JSON Web Token (JWT)
- bcryptjs
- SSLCommerz Payment Gateway
- Cookie Parser
- CORS

## Core Features

- Secure user authentication and authorization.
- Role-based access for users, artists, and administrators.
- Artwork creation, browsing, updating, and deletion.
- Artwork search, category filtering, sorting, and pagination.
- Purchase management with subscription-based purchase limits.
- Customer reviews and comments after successful purchases.
- SSLCommerz sandbox payment integration.
- Transaction verification and payment status management.
- Protected API routes using JWT authentication.

## API Routes

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register an account |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Get authenticated user |
| GET | `/api/artworks` | Browse artworks |
| GET | `/api/artworks/:id` | Get artwork details |
| POST | `/api/artworks` | Create artwork |
| PATCH | `/api/artworks/:id` | Update artwork |
| DELETE | `/api/artworks/:id` | Delete artwork |
| GET | `/api/artworks/my-artworks` | Get artist's artworks |
| GET | `/api/comments/:artworkId` | Get artwork comments |
| POST | `/api/comments/:artworkId` | Add a comment |
| POST | `/api/payments/artwork/checkout` | Start artwork checkout |
| POST | `/api/payments/subscription/checkout` | Start subscription checkout |

## Installation and Setup

1. Clone the repository:

   `git clone https://github.com/bushrarashidtuli/arthub-server.git`

2. Navigate to the project directory:

   `cd arthub-server`

3. Install dependencies:

   `npm install`

4. Create a `.env` file in the project root and configure the following variables:

   ```env
   PORT=5000
   CLIENT_URL=http://localhost:3000
   SERVER_URL=http://localhost:5000
   MONGODB_URI=your_mongodb_connection_string
   JWT_SECRET=your_secure_jwt_secret
   SSLCOMMERZ_STORE_ID=your_store_id
   SSLCOMMERZ_STORE_PASSWORD=your_store_password
   ```

5. Start the development server:

   `npm run dev`

The API will run at `http://localhost:5000`.

## Payment Integration

ArtHub uses SSLCommerz sandbox mode for payment processing and transaction verification. Successful payments update purchase records and subscription information.

## Environment Variables

Never commit your `.env` file or expose database credentials, JWT secrets, or payment gateway credentials publicly.

## Project Repository

[ArtHub Server – GitHub](https://github.com/bushrarashidtuli/arthub-server)