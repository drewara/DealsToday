"""
Agentic AI concept demonstrations
Run with: python agentic_ai_concepts.py
Uses only Python's standard library. These are small educational prototypes,
not production AI agents or a real vector database/MCP implementation.
"""
import math
import re

# -------------------------------
# 1. Embeddings (toy vectors) + vector similarity + RAG
# -------------------------------
documents = [
    {
        "title": "RAG",
        "text": "Retrieval augmented generation searches external documents and gives relevant passages to a language model as context."
    },
    {
        "title": "Embeddings",
        "text": "An embedding represents text as a list of numbers so that similar text can be compared mathematically."
    },
    {
        "title": "MCP",
        "text": "Model Context Protocol standardizes how an AI application connects to external tools and data sources."
    },
    {
        "title": "Multi-agent systems",
        "text": "A multi-agent system uses multiple specialized agents that collaborate or pass tasks to one another."
    },
]

def tokenize(text):
    return re.findall(r"[a-z]+", text.lower())

# A simple bag-of-words vectorizer. It demonstrates vectors and cosine
# similarity, but it is NOT a learned semantic embedding model.
vocabulary = sorted({word for doc in documents for word in tokenize(doc["text"])})

def vectorize(text):
    words = tokenize(text)
    return [words.count(term) for term in vocabulary]

def cosine_similarity(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)

def retrieve(query, top_k=2):
    query_vector = vectorize(query)
    ranked = []
    for doc in documents:
        score = cosine_similarity(query_vector, vectorize(doc["text"]))
        ranked.append((score, doc))
    return sorted(ranked, key=lambda item: item[0], reverse=True)[:top_k]

def rag_answer(question):
    matches = retrieve(question, top_k=2)
    context = [doc["text"] for score, doc in matches if score > 0]
    if not context:
        return "No relevant information was found in the local knowledge base."
    # In a full RAG system, an LLM would write a natural-language answer
    # using this retrieved context. This prototype displays the context.
    return "Retrieved context:\n- " + "\n- ".join(context)

# -------------------------------
# 2. ReAct-style loop: think, act, observe
# -------------------------------
def search_knowledge_base(query):
    results = retrieve(query, top_k=1)
    if results and results[0][0] > 0:
        score, doc = results[0]
        return f"Found {doc['title']}: {doc['text']}"
    return "No matching document found."

tools = {"search_knowledge_base": search_knowledge_base}

def simple_agent(goal, max_steps=3):
    print(f"GOAL: {goal}")
    action = "search_knowledge_base"
    observation = None

    for step in range(1, max_steps + 1):
        print(f"\nStep {step} - THINK: I need information related to the goal.")
        if observation is None:
            print(f"Step {step} - ACT: Call {action}.")
            observation = tools[action](goal)
            print(f"Step {step} - OBSERVE: {observation}")
        else:
            print(f"Step {step} - THINK: I received the tool result, so I can finish.")
            print(f"FINAL: {observation}")
            return observation

    print(f"FINAL: {observation}")
    return observation

# -------------------------------
# 3. Multi-agent pipeline
# -------------------------------
def researcher_agent(topic):
    results = retrieve(topic, top_k=2)
    notes = [doc["text"] for score, doc in results if score > 0]
    return notes

def writer_agent(topic, research_notes):
    if not research_notes:
        return f"No research notes were found for {topic}."
    return f"Short report about {topic}:\n" + "\n".join(
        f"- {note}" for note in research_notes
    )

def reviewer_agent(draft):
    if "No research notes" in draft:
        return "REVIEW: Needs more source material."
    return "REVIEW: Draft contains retrieved supporting information."

def run_multi_agent(topic):
    print(f"TOPIC: {topic}")
    notes = researcher_agent(topic)
    print("RESEARCHER AGENT: collected", len(notes), "notes")
    draft = writer_agent(topic, notes)
    print("WRITER AGENT:\n" + draft)
    review = reviewer_agent(draft)
    print(review)
    return draft, review

if __name__ == "__main__":
    print("=== RAG + VECTOR RETRIEVAL DEMO ===")
    question = "How does retrieval augmented generation retrieve relevant document passages?"
    for score, doc in retrieve(question, top_k=3):
        print(f"{doc['title']}: similarity={score:.3f}")
    print(rag_answer(question))

    print("\n=== REACT-STYLE AGENT DEMO ===")
    simple_agent("Explain how an AI connects to external tools.")

    print("\n=== MULTI-AGENT PIPELINE DEMO ===")
    run_multi_agent("How do multiple specialized agents collaborate and pass tasks?")
