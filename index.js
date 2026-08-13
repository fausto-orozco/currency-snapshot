const express = require("express");
const convertRouter = require("./routes/convert");
const { getCurrencies } = require("./lib/fetchRates");
const { getFlagUrl } = require("./lib/flags");

const app = express();

// Render/Railway assign the port dynamically at deploy time, so we must
// read it from the environment instead of hardcoding one.
const PORT = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", "./views");
app.use(express.static("public"));

app.get("/", async (req, res) => {
  try {
    const currencies = await getCurrencies();
    res.render("index", { currencies, getFlagUrl });
  } catch (err) {
    res.status(502).render("error", {
      message: "Could not load the currency list. Please try again.",
    });
  }
});

app.use(convertRouter);

// Catch-all for unknown routes, and a final safety net for anything that
// throws without being caught locally — keeps the user on our error page
// instead of Express's default HTML stack trace.
app.use((req, res) => {
  res.status(404).render("error", { message: "Page not found." });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render("error", { message: "Something went wrong. Please try again." });
});

app.listen(PORT, () => {
  console.log(`Currency Snapshot listening on port ${PORT}`);
});
