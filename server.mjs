import app from "./index.js";

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log("========================================");
  console.log("DealsToday Backend");
  console.log("========================================");
  console.log(`Server running at http://localhost:${PORT}`);
  console.log("Multi-agent system initialized.");
  console.log("========================================");
});