// Durable Object with Memory and State Management
export class ChatSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.conversationHistory = [];
    this.userContext = {};
  }

  async initialize() {
    // Load persisted state from Durable Object storage
    const stored = await this.state.storage.get(['conversationHistory', 'userContext']);
    this.conversationHistory = stored.get('conversationHistory') || [];
    this.userContext = stored.get('userContext') || {};
  }

  async persist() {
    // Save state to Durable Object storage (persists across sessions)
    await this.state.storage.put({
      conversationHistory: this.conversationHistory,
      userContext: this.userContext,
    });
  }

  async fetch(request) {
    await this.initialize();

    const url = new URL(request.url);

    // Serve frontend files
    if (request.method === "GET" && url.pathname === "/") {
      return this.env.ASSETS.fetch(request);
    }

    // Get conversation history
    if (request.method === "GET" && url.pathname === "/api/history") {
      return new Response(JSON.stringify({
        history: this.conversationHistory,
        context: this.userContext,
      }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Clear conversation
    if (request.method === "POST" && url.pathname === "/api/clear") {
      this.conversationHistory = [];
      this.userContext = {};
      await this.persist();
      
      return new Response(JSON.stringify({ success: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle POST chat messages
    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const { prompt } = await request.json();

        if (!prompt || !prompt.trim()) {
          return new Response(JSON.stringify({ reply: "Please type something." }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        // Add user message to history
        this.conversationHistory.push({
          role: 'user',
          content: prompt,
          timestamp: new Date().toISOString(),
        });

        // Extract user context (simple keyword detection)
        this.extractContext(prompt);

        // Build system prompt with memory
        const systemPrompt = this.buildSystemPrompt();

        // Call Cloudflare AI model
        let reply;
        try {
          const aiResponse = await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: prompt }
            ],
          });

          reply = aiResponse.response || aiResponse.output_text || "I couldn't generate a response.";
        } catch (err) {
          console.error('AI Error:', err);
          reply = "Sorry, I'm having trouble connecting to the AI. Please try again or deploy the app for better performance.";
        }

        // Add assistant response to history
        this.conversationHistory.push({
          role: 'assistant',
          content: reply,
          timestamp: new Date().toISOString(),
        });

        // Persist state
        await this.persist();

        return new Response(JSON.stringify({ 
          reply,
          context: this.userContext,
          messageCount: this.conversationHistory.length,
        }), {
          headers: { "Content-Type": "application/json" },
        });

      } catch (err) {
        console.error('Error:', err);
        return new Response(JSON.stringify({ 
          reply: "Error: " + err.message 
        }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    return new Response("Not found", { status: 404 });
  }

  buildSystemPrompt() {
    let prompt = `You are a helpful, friendly AI assistant. You have a good memory and remember details from our conversation.

Be conversational, engaging, and helpful. Ask follow-up questions when appropriate.`;

    if (Object.keys(this.userContext).length > 0) {
      prompt += `\n\nWhat you know about the user:\n${JSON.stringify(this.userContext, null, 2)}`;
    }

    return prompt;
  }

  extractContext(message) {
    const lowerMessage = message.toLowerCase();
    
    // Extract name
    const nameMatch = message.match(/(?:my name is|i'm|i am|call me) ([a-z]+)/i);
    if (nameMatch) {
      this.userContext.name = nameMatch[1];
    }

    // Extract interests
    const interests = ['coding', 'programming', 'travel', 'music', 'sports', 'reading', 'gaming', 'cooking'];
    interests.forEach(interest => {
      if (lowerMessage.includes(interest)) {
        if (!this.userContext.interests) {
          this.userContext.interests = [];
        }
        if (!this.userContext.interests.includes(interest)) {
          this.userContext.interests.push(interest);
        }
      }
    });

    // Extract location
    const locationMatch = message.match(/(?:i live in|i'm from|from) ([a-z\s]+)/i);
    if (locationMatch) {
      this.userContext.location = locationMatch[1].trim();
    }

    // Track conversation topics
    if (!this.userContext.topicsDiscussed) {
      this.userContext.topicsDiscussed = [];
    }
    
    // Simple topic extraction
    if (lowerMessage.length > 20) {
      const topic = message.substring(0, 50);
      this.userContext.topicsDiscussed.push(topic);
      // Keep only last 5 topics
      if (this.userContext.topicsDiscussed.length > 5) {
        this.userContext.topicsDiscussed.shift();
      }
    }
  }
}

// Main Worker Entry Point
export default {
  async fetch(request, env) {
    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Route to Durable Object
    const id = env.CHAT_SESSION.idFromName("global");
    const obj = env.CHAT_SESSION.get(id);
    const response = await obj.fetch(request);

    // Add CORS headers
    const newResponse = new Response(response.body, response);
    Object.entries(corsHeaders).forEach(([key, value]) => {
      newResponse.headers.set(key, value);
    });

    return newResponse;
  },
};