# AI Chatbot with Memory - Cloudflare Workers

An AI-powered chatbot built on Cloudflare's edge infrastructure with persistent memory and state management.

## 🌐 Live Demo
**https://cf-ai-chatbot.ofoeduchisomd.workers.dev**

## ✅ Assignment Requirements Met

### 1. LLM Integration ✓
- Uses **Llama 3.1 8B Instruct** via Cloudflare Workers AI
- Provides intelligent, context-aware conversational responses

### 2. Workflow / Coordination ✓
- **Durable Objects** manage conversation state and persistence
- Automatic state synchronization across sessions

### 3. User Input via Chat ✓
- Modern, responsive web interface
- Real-time chat with typing indicators
- Mobile-friendly design

### 4. Memory / State ✓
- **Conversation History**: Stores all messages with timestamps
- **User Context Extraction**: Automatically learns:
  - User's name
  - Interests (coding, travel, music, etc.)
  - Location
  - Recent conversation topics
- **Persistent Storage**: All data saved in Durable Object storage