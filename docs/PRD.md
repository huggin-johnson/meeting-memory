# Meeting Memory

## Product Requirements & Technical Specification — MVP

**Working name:** Meeting Memory  
**Platform:** Windows desktop first  
**Primary stack:** Electron + React + TypeScript  
**Product category:** Real-time AI working-memory assistant  
**Status:** MVP specification / vibe-coding blueprint

---

# 1. Product Definition

## 1.1 One-line description

**Meeting Memory is a private, real-time AI working-memory assistant that helps you recover your train of thought during important conversations.**

## 1.2 Product thesis

> **You already know what to say. Meeting Memory helps you remember it when it matters.**

The product is not primarily a meeting recorder, transcription tool, meeting summarizer, or AI answer engine.

It continuously observes the user's speech and meeting context to understand:

- what the user is currently talking about
- what they were trying to explain
- what they have already covered
- what remains
- what questions were asked
- which thoughts were left unfinished
- whether the user appears to be losing their flow

When the system detects that the user has genuinely lost, abandoned, or is struggling to complete a thought, it proactively surfaces a small, context-grounded cue.

The user should normally **never need to ask for help manually**.

---

# 2. The Core Experience

The defining interaction is:

### User speaks normally

↓

### Meeting Memory continuously builds a model of the conversation

↓

### User begins to lose the thread

Signals may include:

- unusually long pause
- sudden increase in fillers
- repeated/restarted phrases
- incomplete sentence
- semantic degradation
- rambling
- topic drift
- contradiction with the previously expressed thought
- abrupt abandonment of an active thought
- repeated attempts to formulate the same idea
- sudden change in speaking pattern
  ↓

### Meeting Memory predicts the unfinished thought

↓

### A tiny recovery cue appears

Example:

> **You were explaining why we chose Algolia**  
> → Existing infrastructure  
> → Lower DB load  
> → Faster search
> ↓

### User glances at it and continues naturally

No button. No typing. No “Ask AI.” No interruption.
That is the **magic moment** the MVP must prove.
