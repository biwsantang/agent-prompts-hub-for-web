"use client";
import { useChat } from "@ai-sdk/react";
import { Button } from "@ui-sdk/react/button";
import { DefaultChatTransport } from "ai";
import { useState } from "react";
export function Assistant() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/assist" }),
  });
  return (
    <details className="assistant">
      <summary>
        Prompt assistant <span>Optional · sign in required</span>
      </summary>
      <p>
        Ask for help improving a prompt. Only what you enter here is sent to the
        configured AI provider.
      </p>
      <div aria-live="polite">
        {messages.map((message) => (
          <p key={message.id}>
            <b>{message.role === "user" ? "You" : "Assistant"}:</b>{" "}
            {message.parts
              .filter((part) => part.type === "text")
              .map((part) => part.text)
              .join("")}
          </p>
        ))}
      </div>
      {error && (
        <p role="alert">
          The assistant could not respond. Check that you are signed in and the
          provider is configured.
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!input.trim()) return;
          void sendMessage({ text: input });
          setInput("");
        }}
      >
        <label htmlFor="assistant-input">Your question</label>
        <textarea
          id="assistant-input"
          value={input}
          maxLength={4000}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button type="submit" disabled={status !== "ready"}>
          Send
        </Button>
      </form>
    </details>
  );
}
