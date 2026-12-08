
import { useEffect, useRef, useState } from "react";
import {
  Search,
  Heart,
  Sparkles,
  ExternalLink,
  RefreshCw,
  ArrowUpDown,
  Trophy,
  Tag,
  Bot,
  SearchCheck,
  Scale,
  ShieldCheck,
} from "lucide-react";
import {
  isProductWithinPriceLimit,
  parsePriceLimit,
} from "../productPricing.mjs";
import "./styles.css";

export default function App() {
  const [query, setQuery] = useState("");
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedProducts, setSavedProducts] = useState([]);
  const [activeTab, setActiveTab] = useState("results");
  const [sortByPrice, setSortByPrice] = useState(false);

  const [aiComparison, setAiComparison] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [liveProcessingMs, setLiveProcessingMs] = useState(0);
  const [completedProcessingMs, setCompletedProcessingMs] = useState(0);
  const [currentAgent, setCurrentAgent] = useState("Starting agents");
  const [currentAgentMessage, setCurrentAgentMessage] = useState(
    "Preparing the comparison workflow."
  );
  const processingStartedAt = useRef(null);

  useEffect(() => {
    if (!aiLoading) return undefined;

    const timer = window.setInterval(() => {
      if (processingStartedAt.current !== null) {
        setLiveProcessingMs(performance.now() - processingStartedAt.current);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [aiLoading]);

  async function searchDeals(searchText = query) {
    const search = searchText.trim();

    if (!search) {
      setError("Enter a product to search for.");
      return;
    }

    setLoading(true);
    setActiveTab("results");
    setError("");
    setAiError("");
    setAiComparison(null);
    setSortByPrice(false);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/search?q=${encodeURIComponent(search)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Product search failed.");
      }

      const results = Array.isArray(data.products)
        ? data.products.filter((product) =>
            isProductWithinPriceLimit(product, parsePriceLimit(search))
          )
        : [];

      setDeals(results);
      setQuery(search);

      if (results.length === 0) {
        setError("No products were returned. Try another search.");
      }
    } catch (err) {
      console.error("Product search error:", err);
      setDeals([]);

      setError(
        err instanceof TypeError
          ? "Could not connect to the backend. Make sure node server.mjs is running."
          : err.message || "Could not load products."
      );
    } finally {
      setLoading(false);
    }
  }

  async function compareWithAI() {
    if (deals.length === 0) {
      setAiError("Search for products before comparing them.");
      return;
    }

    setAiLoading(true);
    setAiError("");
    setAiComparison(null);
    processingStartedAt.current = performance.now();
    setLiveProcessingMs(0);
    setCompletedProcessingMs(0);
    setCurrentAgent("Orchestrator");
    setCurrentAgentMessage("Starting the multi-agent workflow.");

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 180_000);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/compare?stream=true`,
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query,
            products: deals,
          }),
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || `AI comparison failed (HTTP ${response.status}).`);
      }

      if (!response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) {
        throw new Error("The AI comparison stream was unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          throw new Error("The AI comparison ended before a result arrived. Please try again.");
        }

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const eventText of events) {
          const dataLine = eventText
            .split("\n")
            .find((line) => line.startsWith("data: "));

          if (!dataLine) continue;

          const event = JSON.parse(dataLine.slice(6));

          if (event.type === "activity") {
            setCurrentAgent(event.event.agent);
            setCurrentAgentMessage(event.event.message);
          } else if (event.type === "result") {
            setAiComparison(event.result);
            return;
          } else if (event.type === "error") {
            throw new Error(event.error || "AI comparison failed.");
          }
        }
      }
    } catch (err) {
      console.error("AI comparison error:", err);

      setAiError(
        err.name === "AbortError"
          ? "The AI comparison timed out. Please try again."
          : err instanceof TypeError
          ? "The connection to the AI comparison server was interrupted. Please try again."
          : err.message || "Could not compare products."
      );
    } finally {
      window.clearTimeout(timeout);
      controller.abort();
      if (processingStartedAt.current !== null) {
        const elapsed = performance.now() - processingStartedAt.current;
        setLiveProcessingMs(elapsed);
        setCompletedProcessingMs(elapsed);
      }
      processingStartedAt.current = null;
      setAiLoading(false);
    }
  }

  function getTitle(product) {
    return product.title || "Product listing";
  }

  function getPrice(product) {
    return product.price || "Price unavailable";
  }

  function getNumericPrice(product) {
    const match = String(product.price || "").match(
      /\d[\d,]*(?:\.\d{1,2})?/
    );

    if (!match) return null;

    const price = Number(match[0].replace(/,/g, ""));

    return Number.isFinite(price) ? price : null;
  }

  function getStore(product) {
    return product.store || "Retailer not specified";
  }

  function getLink(product) {
    return product.link || "";
  }

  function getImage(product) {
    return product.image || "";
  }

  function getProductId(product) {
    return JSON.stringify([
      getStore(product),
      product.link || getTitle(product),
      getPrice(product),
    ]);
  }

  function toggleSaved(product) {
    const productId = getProductId(product);

    setSavedProducts((previous) =>
      previous.some((item) => getProductId(item) === productId)
        ? previous.filter((item) => getProductId(item) !== productId)
        : [...previous, product]
    );
  }

  const pricedDeals = deals.filter(
    (product) => getNumericPrice(product) !== null
  );

  const cheapestPrice =
    pricedDeals.length > 0
      ? Math.min(...pricedDeals.map(getNumericPrice))
      : null;

  const highestPrice =
    pricedDeals.length > 0
      ? Math.max(...pricedDeals.map(getNumericPrice))
      : null;

  const visibleDeals = activeTab === "saved" ? savedProducts : deals;
  const displayedDeals = [...visibleDeals].sort((a, b) => {
    if (!sortByPrice) return 0;

    const priceA = getNumericPrice(a);
    const priceB = getNumericPrice(b);

    if (priceA === null) return 1;
    if (priceB === null) return -1;

    return priceA - priceB;
  });

  const displayedProcessingMs =
    Number(aiComparison?.duration) > 0
      ? Number(aiComparison.duration)
      : completedProcessingMs || liveProcessingMs;

  const agents = [
    {
      name: "Orchestrator",
      role: "Workflow coordinator",
      description:
        "Coordinates the full comparison workflow, passes findings between agents, tracks progress, and requests one revision when recommendations need another review.",
      icon: Bot,
    },
    {
      name: "Research Agent",
      role: "Product researcher",
      description:
        "Reviews returned listings, filters out unrelated products and accessories, respects the search and budget, and selects the relevant products for comparison.",
      icon: SearchCheck,
    },
    {
      name: "Comparison Agent",
      role: "Deal matcher",
      description:
        "Groups listings for the same product, keeps important model and size differences separate, and identifies the lowest readable price in each group.",
      icon: Scale,
    },
    {
      name: "Critic Agent",
      role: "Recommendation reviewer",
      description:
        "Independently checks the recommendations for budget compliance, accurate matching, unsupported claims, and cheaper offers before approving the results.",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark" aria-hidden="true">
            <Tag size={17} strokeWidth={2.4} />
          </span>
          Deals<span className="brand-accent">Today</span>
        </a>

        <nav className="view-switch" aria-label="Product views">
          <button
            className={`view-nav ${activeTab === "results" ? "active" : ""}`}
            onClick={() => setActiveTab("results")}
            aria-pressed={activeTab === "results"}
          >
            <Search size={17} />
            Search results
          </button>
          <button
            className={`view-nav ${activeTab === "saved" ? "active" : ""}`}
            onClick={() => setActiveTab("saved")}
            aria-pressed={activeTab === "saved"}
          >
            <Heart size={17} />
            Saved ({savedProducts.length})
          </button>
          <button
            className={`view-nav ${activeTab === "agents" ? "active" : ""}`}
            onClick={() => setActiveTab("agents")}
            aria-pressed={activeTab === "agents"}
          >
            <Bot size={17} />
            Agents
          </button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="eyebrow">
            SMARTER SHOPPING STARTS HERE
          </div>

          <h1>
            Good finds.
            <br />
            <span>Better prices.</span>
          </h1>

          <p>
            Compare products across retailers and find options
            that fit your budget.
          </p>

          <form
            className="search-row"
            onSubmit={(event) => {
              event.preventDefault();
              searchDeals();
            }}
          >
            <div className="search-box">
              <Search size={20} />

              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Try headphones under $100..."
                aria-label="Search products"
              />
            </div>

            <button
              className="primary-button"
              type="submit"
              disabled={loading}
            >
              {loading ? "Searching..." : "Find products"}
            </button>
          </form>

          <div className="suggestions">
            <span>Try:</span>

            {[
              "wireless headphones",
              "laptop for school",
              "gaming mouse",
            ].map((suggestion) => (
              <button
                type="button"
                key={suggestion}
                onClick={() => {
                  setQuery(suggestion);
                  searchDeals(suggestion);
                }}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </section>

        <section className="deals-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                {activeTab === "saved"
                  ? "SAVED PRODUCTS"
                  : activeTab === "agents"
                    ? "DEALSTODAY AGENTS"
                    : "SEARCH RESULTS"}
              </div>
              <h2>
                {activeTab === "saved"
                  ? "Your saved products"
                  : activeTab === "agents"
                    ? "Meet the agents"
                    : "Products worth a look"}
              </h2>
              <p>
                {activeTab === "saved"
                  ? "Your saved products stay here while you browse other searches."
                  : activeTab === "agents"
                    ? "A four-step team that researches, compares, and reviews every AI recommendation."
                    : "Listings and prices returned by Google Shopping."}
              </p>
            </div>

            {activeTab === "agents" ? <Bot size={25} /> : <Sparkles size={25} />}
          </div>

          {activeTab === "agents" ? (
            <div className="agent-directory">
              {agents.map(({ name, role, description, icon: AgentIcon }, index) => (
                <article className="agent-card" key={name}>
                  <div className="agent-card-topline">
                    <span className="agent-number">0{index + 1}</span>
                    <AgentIcon size={24} />
                  </div>
                  <div className="eyebrow">{role}</div>
                  <h3>{name}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          ) : (
            <>

          {loading && (
            <p className="status-message">
              <RefreshCw size={16} />
              Searching products...
            </p>
          )}

          {error && !loading && (
            <div className="error-message">
              <h3>We couldn't complete that search</h3>
              <p>{error}</p>

              <button
                className="primary-button"
                onClick={() => searchDeals()}
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && visibleDeals.length === 0 && (
            <div className="empty-state">
              <span>🛍️</span>
              <h3>
                {activeTab === "saved"
                  ? "No saved products yet"
                  : "What are you looking for?"}
              </h3>
              <p>
                {activeTab === "saved"
                  ? "Tap the heart on any product to keep it here."
                  : "Search for a product above to compare available listings."}
              </p>
            </div>
          )}

          {activeTab === "results" && !loading && deals.length > 0 && (
            <div className="comparison-panel">
              <div className="comparison-title">
                <div>
                  <div className="eyebrow">PRICE COMPARISON</div>
                  <h3>Find the lowest listed price</h3>
                </div>

                <Trophy size={23} />
              </div>

              <p>
                {pricedDeals.length} of {deals.length} listings have a
                readable price.
              </p>

              {cheapestPrice !== null && (
                <div className="comparison-stats">
                  <div className="comparison-stat">
                    <span>Lowest listed price</span>
                    <strong>${cheapestPrice.toFixed(2)}</strong>
                  </div>

                  <div className="comparison-stat">
                    <span>Highest listed price</span>
                    <strong>${highestPrice.toFixed(2)}</strong>
                  </div>

                  <div className="comparison-stat">
                    <span>Price difference</span>
                    <strong>
                      ${(highestPrice - cheapestPrice).toFixed(2)}
                    </strong>
                  </div>
                </div>
              )}

              <button
                className="sort-button"
                onClick={() =>
                  setSortByPrice((previous) => !previous)
                }
              >
                <ArrowUpDown size={16} />
                {sortByPrice
                  ? "Show original order"
                  : "Sort by lowest price"}
              </button>

              <button
                className="primary-button"
                type="button"
                onClick={compareWithAI}
                disabled={aiLoading || loading}
              >
                <Sparkles size={16} />
                {aiLoading
                  ? "Analyzing products..."
                  : "Compare with AI"}
              </button>

              <p className="comparison-note">
                Listings may not represent identical products.
                Check model details, shipping costs, and seller
                information before purchasing.
              </p>
            </div>
          )}

          {activeTab === "results" && aiLoading && (
            <div className="comparison-panel">
              <div className="live-processing" aria-live="polite">
                <span className="live-processing-dot" />
                <div>
                  <strong>{currentAgent} is working</strong>
                  <span>{currentAgentMessage}</span>
                </div>
                <b>{(liveProcessingMs / 1000).toFixed(1)}s</b>
              </div>
              <p className="status-message">
                <RefreshCw size={16} />
                AI is checking matching products and comparing prices...
              </p>
            </div>
          )}

          {activeTab === "results" && aiError && (
            <div className="error-message">
              <h3>AI comparison unavailable</h3>
              <p>{aiError}</p>
            </div>
          )}

          {activeTab === "results" && aiComparison && (
            <section className="comparison-panel">
              <div className="comparison-title">
                <div>
                  <div className="eyebrow">DEALSTODAY AI AGENT</div>
                  <h3>AI price comparison</h3>
                </div>

                <Sparkles size={23} />
              </div>

              <p>{aiComparison.summary}</p>

              <div className="agent-run-summary" aria-label="Agent run summary">
                <div>
                  <span>Processing time</span>
                  <strong>{(displayedProcessingMs / 1000).toFixed(1)}s</strong>
                </div>
                <div>
                  <span>Revisions</span>
                  <strong>{aiComparison.revisions ?? 0}</strong>
                </div>
                <div>
                  <span>Agent status</span>
                  <strong>{aiComparison.approved ? "Approved" : "Needs review"}</strong>
                </div>
              </div>

              {Array.isArray(aiComparison.activity) && aiComparison.activity.length > 0 && (
                <div className="agent-activity">
                  <div className="agent-subheading">
                    <span>Agent activity</span>
                    <span>{aiComparison.activity.length} events</span>
                  </div>
                  <ol>
                    {aiComparison.activity.map((event, eventIndex) => (
                      <li key={`${event.agent}-${event.status}-${eventIndex}`}>
                        <span className={`activity-dot ${event.status}`} />
                        <div>
                          <strong>{event.agent}</strong>
                          <span>{event.message}</span>
                        </div>
                        <small>{event.status.replaceAll("_", " ")}</small>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {aiComparison.critic && (
                <div className="critic-feedback">
                  <div className="agent-subheading">
                    <span>Critic Agent feedback</span>
                    <span className={aiComparison.critic.approved ? "approved-label" : "review-label"}>
                      {aiComparison.critic.approved ? "Approved" : "Revision requested"}
                    </span>
                  </div>
                  <p>{aiComparison.critic.summary}</p>
                  {Array.isArray(aiComparison.critic.issues) && aiComparison.critic.issues.length > 0 && (
                    <ul>
                      {aiComparison.critic.issues.map((issue, issueIndex) => (
                        <li key={`${issue}-${issueIndex}`}>{issue}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {aiComparison.groups.length === 0 ? (
                <p>
                  The AI couldn't confidently match these listings.
                  Try a more specific product search.
                </p>
              ) : (
                aiComparison.groups.map((group, groupIndex) => {
                  const bestProduct = deals[group.bestProductIndex];

                  if (!bestProduct) return null;

                  return (
                    <div
                      className="ai-result"
                      key={`${group.productName}-${groupIndex}`}
                    >
                      <h4>{group.productName}</h4>

                      <p>{group.reason}</p>

                      <p>
                        <strong>Best listed offer:</strong>{" "}
                        {bestProduct.title}
                      </p>

                      <p>
                        <strong>Price:</strong> {bestProduct.price}
                      </p>

                      <p>
                        <strong>Store:</strong> {bestProduct.store}
                      </p>

                      {bestProduct.link && (
                        <a
                          className="view-deal"
                          href={bestProduct.link}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Check best offer <ExternalLink size={15} />
                        </a>
                      )}

                      <p className="comparison-note">
                        Matched against {group.productIndices.length}{" "}
                        listing(s). Confirm the exact model, condition,
                        shipping, and seller details before purchasing.
                      </p>
                    </div>
                  );
                })
              )}
            </section>
          )}

          <div className="product-grid">
            {displayedDeals.map((product) => {
              const id = getProductId(product);
              const link = getLink(product);
              const image = getImage(product);
              const numericPrice = getNumericPrice(product);

              const isCheapest =
                activeTab === "results" &&
                numericPrice !== null &&
                numericPrice === cheapestPrice;

              return (
                <article className="product-card" key={id}>
                  <div className="product-image">
                    {image ? (
                      <img
                        src={image}
                        alt={getTitle(product)}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <span>🛍️</span>
                    )}

                    {isCheapest && (
                      <span className="lowest-price-badge">
                        Lowest price
                      </span>
                    )}

                    <button
                      className="heart-button"
                      aria-label={
                        savedProducts.some(
                          (item) => getProductId(item) === id
                        )
                          ? "Unsave product"
                          : "Save product"
                      }
                      onClick={() => toggleSaved(product)}
                    >
                      <Heart
                        size={19}
                        fill={
                          savedProducts.some(
                            (item) => getProductId(item) === id
                          )
                            ? "currentColor"
                            : "none"
                        }
                      />
                    </button>
                  </div>

                  <div className="product-info">
                    <div className="product-meta">Product</div>
                    <h3>{getTitle(product)}</h3>
                    <div className="price-line">{getPrice(product)}</div>
                    <p>Retailer: {getStore(product)}</p>

                    {isCheapest && (
                      <p className="best-price-message">
                        Lowest listed price in these results.
                      </p>
                    )}

                    {product.rating != null && (
                      <p>
                        Rating: {product.rating}
                        {product.reviews != null
                          ? ` (${product.reviews} reviews)`
                          : ""}
                      </p>
                    )}

                    {link ? (
                      <a
                        className="view-deal"
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Check listing <ExternalLink size={15} />
                      </a>
                    ) : (
                      <p className="missing-link">
                        No retailer link was provided.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
