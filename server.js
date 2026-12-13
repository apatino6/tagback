// tagback server
require("dotenv").config({ quiet: true });
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const multer = require("multer");
const qrcode = require("qrcode");
const db = require("./db");
const { makepassword, checkpassword } = require("./passwords");

if (!process.env.SESSION_SECRET) {
  throw new Error("set SESSION_SECRET in .env first");
}

const app = express();
const categories = ["Keys", "Wallet", "Bag", "Laptop", "Phone", "Other"];
const baseurl = process.env.BASE_URL || "http://localhost:3000";

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: false }));

// no maxAge so you get logged out when the browser closes
app.use(session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false }));

// stuff every page can use
app.use(function (req, res, next) {
  res.locals.user = req.session.user || null;
  res.locals.notice = "";
  // the popup check (/check) shouldn't use up messages meant for the next page
  if (req.path !== "/check") {
    res.locals.notice = req.session.notice || "";
    delete req.session.notice;
  }
  res.locals.newreports = 0;
  res.locals.showdate = function (date) {
    return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  if (!req.session.user) return next();

  // count open reports for the red badge
  const sql = `SELECT COUNT(*) AS total FROM reports
               JOIN items ON reports.item_id = items.item_id
               WHERE items.user_id = ? AND reports.resolved = FALSE`;
  db.query(sql, [req.session.user.id], function (err, rows) {
    if (!err) res.locals.newreports = rows[0].total;
    next();
  });
});

// ---------- photos ----------

const uploads = path.join(__dirname, "public", "uploads");
fs.mkdirSync(uploads, { recursive: true });
const types = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };

const upload = multer({
  storage: multer.diskStorage({
    destination: uploads,
    // random name so nobody can guess it
    filename: function (req, file, done) {
      done(null, crypto.randomBytes(12).toString("hex") + types[file.mimetype]);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, done) {
    if (!types[file.mimetype]) req.photoerror = "Choose a JPG, PNG, WebP, or GIF photo.";
    done(null, Boolean(types[file.mimetype]));
  },
});

// reads the form and the photo, and saves any upload error for later
function getphoto(req, res, next) {
  upload.single("photo")(req, res, function (err) {
    if (err) req.photoerror = err.code === "LIMIT_FILE_SIZE" ? "Choose a photo smaller than 5 MB." : "That photo couldn't be uploaded.";
    next();
  });
}

function deletephoto(name) {
  if (name) fs.unlink(path.join(uploads, path.basename(name)), function () {});
}

// ---------- helpers ----------

function showerror(res, err) {
  console.error(err.message);
  res.status(500).render("error", { title: "Something went wrong", message: "We couldn't do that. Please try again." });
}

function notfound(res) {
  res.status(404).render("error", { title: "Page not found", message: "This page or tag does not exist." });
}

// sends you to login if you aren't logged in
function checklogin(req, res, next) {
  res.set("Cache-Control", "no-store");
  if (req.session.user) return next();
  // remember the page so we can come back after login
  if (req.method === "GET") req.session.goback = req.originalUrl;
  res.redirect("/login");
}

function login(req, res, user) {
  const goback = req.session.goback || "/items";
  delete req.session.goback;
  req.session.user = { id: user.user_id, name: user.name };
  res.redirect(goback);
}

// ---------- public pages ----------

app.get("/", function (req, res) {
  res.render("index", { title: "Home", error: "" });
});

app.get("/about", function (req, res) {
  res.render("about", { title: "About" });
});

// ---------- register, login, logout ----------

app.get("/register", function (req, res) {
  res.render("register", { title: "Register", form: {}, error: "" });
});

app.post("/register", function (req, res) {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const form = { name: name, email: email };

  let error = "";
  if (name.length < 2 || name.length > 60) error = "Enter a name between 2 and 60 characters.";
  else if (!email.includes("@") || email.length > 120) error = "Enter a valid email address.";
  else if (password.length < 8) error = "Use a password with at least 8 characters.";
  else if (password !== req.body.confirm) error = "The passwords do not match.";
  if (error) return res.render("register", { title: "Register", form: form, error: error });

  const saved = makepassword(password);
  const sql = "INSERT INTO users (name, email, password_hash, salt) VALUES (?, ?, ?, ?)";
  db.query(sql, [name, email, saved.hash, saved.salt], function (err, result) {
    if (err && err.code === "ER_DUP_ENTRY") {
      return res.render("register", { title: "Register", form: form, error: "That email is already registered. Try logging in." });
    }
    if (err) return showerror(res, err);
    login(req, res, { user_id: result.insertId, name: name });
  });
});

app.get("/login", function (req, res) {
  res.render("login", { title: "Log in", email: "", error: "" });
});

app.post("/login", function (req, res) {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  db.query("SELECT * FROM users WHERE email = ?", [email], function (err, users) {
    if (err) return showerror(res, err);
    if (users.length === 0 || !checkpassword(password, users[0].salt, users[0].password_hash)) {
      return res.render("login", { title: "Log in", email: email, error: "The email or password is incorrect." });
    }
    login(req, res, users[0]);
  });
});

app.post("/logout", function (req, res) {
  req.session.destroy(function () {
    res.redirect("/");
  });
});

// app.js asks this every 20 seconds so the popup can show new reports
app.get("/check", function (req, res) {
  res.set("Cache-Control", "no-store");
  if (!req.session.user) return res.status(401).json({ error: "log in first" });
  const sql = `SELECT items.name AS item_name FROM reports
               JOIN items ON reports.item_id = items.item_id
               WHERE items.user_id = ? AND reports.resolved = FALSE
               ORDER BY reports.created_at DESC`;
  db.query(sql, [req.session.user.id], function (err, rows) {
    if (err) return res.status(500).json({ error: "couldn't check" });
    res.json({ count: rows.length, latest: rows.length ? rows[0].item_name : "" });
  });
});

// ---------- your items (login needed) ----------

app.use("/items", checklogin);

// gets one item, but only if it's yours
function getitem(req, res, next) {
  const sql = "SELECT * FROM items WHERE item_id = ? AND user_id = ?";
  db.query(sql, [req.params.id, req.session.user.id], function (err, items) {
    if (err) return showerror(res, err);
    if (items.length === 0) return notfound(res);
    req.item = items[0];
    next();
  });
}

// reads and checks the item form
function readform(req) {
  const body = req.body || {};
  const form = {
    name: String(body.name || "").trim(),
    category: String(body.category || ""),
    description: String(body.description || "").trim(),
    finder_note: String(body.finder_note || "").trim(),
    status: String(body.status || ""),
  };
  let error = "";
  if (req.photoerror) error = req.photoerror;
  else if (form.name.length < 2 || form.name.length > 80) error = "Enter an item name between 2 and 80 characters.";
  else if (!categories.includes(form.category)) error = "Choose one of the listed categories.";
  else if (form.status !== "safe" && form.status !== "lost") error = "Choose a valid status.";
  else if (form.description.length > 500 || form.finder_note.length > 300) error = "The description or finder note is too long.";
  return { form: form, error: error };
}

function showform(res, title, form, action, error) {
  res.render("item-form", { title: title, form: form, categories: categories, action: action, error: error });
}

// read: list your items and the newest open report
app.get("/items", function (req, res) {
  db.query("SELECT * FROM items WHERE user_id = ? ORDER BY created_at DESC", [req.session.user.id], function (err, items) {
    if (err) return showerror(res, err);
    const sql = `SELECT reports.*, items.name AS item_name FROM reports
                 JOIN items ON reports.item_id = items.item_id
                 WHERE items.user_id = ? AND reports.resolved = FALSE
                 ORDER BY reports.created_at DESC LIMIT 1`;
    db.query(sql, [req.session.user.id], function (err, reports) {
      if (err) return showerror(res, err);
      res.render("items", { title: "Your items", items: items, latest: reports[0] || null });
    });
  });
});

// create: show the empty form
app.get("/items/new", function (req, res) {
  showform(res, "Add an item", { category: "Other", status: "safe" }, "/items", "");
});

// create: save the new item
app.post("/items", getphoto, function (req, res) {
  const data = readform(req);
  const photo = req.file ? req.file.filename : null;
  if (data.error) {
    deletephoto(photo);
    return showform(res, "Add an item", data.form, "/items", data.error);
  }
  const item = data.form;
  // random 8 character code for the tag, like 9F3A0C1B
  const code = crypto.randomBytes(4).toString("hex").toUpperCase();
  const sql = `INSERT INTO items (user_id, name, category, description, finder_note, status, tag_code, photo)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
  const values = [req.session.user.id, item.name, item.category, item.description, item.finder_note, item.status, code, photo];
  db.query(sql, values, function (err, result) {
    if (err) {
      deletephoto(photo);
      return showerror(res, err);
    }
    req.session.notice = "Item added. Your tag is ready to print.";
    res.redirect("/items/" + result.insertId);
  });
});

// read: one item and its qr code
app.get("/items/:id", getitem, function (req, res) {
  const tagurl = baseurl + "/tag/" + req.item.tag_code;
  qrcode.toDataURL(tagurl, { width: 240 }, function (err, qr) {
    if (err) return showerror(res, err);
    res.render("item", { title: req.item.name, item: req.item, tagurl: tagurl, qr: qr });
  });
});

// update: show the form with the saved stuff
app.get("/items/:id/edit", getitem, function (req, res) {
  showform(res, "Edit item", req.item, "/items/" + req.item.item_id + "/edit", "");
});

// update: save the changes, a new photo replaces the old one
app.post("/items/:id/edit", getitem, getphoto, function (req, res) {
  const data = readform(req);
  const action = "/items/" + req.item.item_id + "/edit";
  const newphoto = req.file ? req.file.filename : null;
  if (data.error) {
    deletephoto(newphoto);
    data.form.photo = req.item.photo;
    return showform(res, "Edit item", data.form, action, data.error);
  }
  let photo = req.item.photo;
  if (newphoto) photo = newphoto;
  else if (req.body.remove_photo === "yes") photo = null;

  const item = data.form;
  const sql = `UPDATE items SET name = ?, category = ?, description = ?, finder_note = ?, status = ?, photo = ?
               WHERE item_id = ? AND user_id = ?`;
  const values = [item.name, item.category, item.description, item.finder_note, item.status, photo, req.item.item_id, req.session.user.id];
  db.query(sql, values, function (err) {
    if (err) {
      deletephoto(newphoto);
      return showerror(res, err);
    }
    if (photo !== req.item.photo) deletephoto(req.item.photo);
    req.session.notice = "Item updated.";
    res.redirect("/items/" + req.item.item_id);
  });
});

// update: switch between safe and lost
app.post("/items/:id/status", getitem, function (req, res) {
  const status = req.item.status === "lost" ? "safe" : "lost";
  db.query("UPDATE items SET status = ? WHERE item_id = ? AND user_id = ?", [status, req.item.item_id, req.session.user.id], function (err) {
    if (err) return showerror(res, err);
    req.session.notice = status === "lost" ? "Item marked as lost." : "Item marked as safe.";
    res.redirect("/items/" + req.item.item_id);
  });
});

// delete: the reports go too because of ON DELETE CASCADE
app.post("/items/:id/delete", getitem, function (req, res) {
  db.query("DELETE FROM items WHERE item_id = ? AND user_id = ?", [req.item.item_id, req.session.user.id], function (err) {
    if (err) return showerror(res, err);
    deletephoto(req.item.photo);
    req.session.notice = "Item deleted. Its tag doesn't work anymore.";
    res.redirect("/items");
  });
});

// ---------- tag pages (public, but reports need login) ----------

// the code box sends the typed code here
app.post("/find", function (req, res) {
  const code = String(req.body.code || "").trim().replace("-", "").toUpperCase();
  if (code.length !== 8) {
    return res.render("index", { title: "Home", error: "Enter the 8 character code printed on the tag." });
  }
  res.redirect("/tag/" + code);
});

// gets an item by its tag code, only the public stuff
function gettag(req, res, next) {
  const sql = "SELECT item_id, name, category, finder_note, status, tag_code, photo FROM items WHERE tag_code = ?";
  db.query(sql, [req.params.code.toUpperCase()], function (err, items) {
    if (err) return showerror(res, err);
    if (items.length === 0) return notfound(res);
    req.tagitem = items[0];
    next();
  });
}

app.get("/tag/:code", gettag, function (req, res) {
  res.render("tag", { title: "Found an item", item: req.tagitem });
});

app.get("/tag/:code/report", checklogin, gettag, function (req, res) {
  res.render("report-form", { title: "Leave a found report", item: req.tagitem, form: { finder_name: req.session.user.name }, error: "" });
});

app.post("/tag/:code/report", checklogin, gettag, function (req, res) {
  const form = {
    finder_name: String(req.body.finder_name || "").trim(),
    contact: String(req.body.contact || "").trim(),
    message: String(req.body.message || "").trim(),
  };
  let error = "";
  if (form.finder_name.length < 2 || form.finder_name.length > 60) error = "Enter a name between 2 and 60 characters.";
  else if (form.contact.length > 120) error = "Keep contact info under 120 characters.";
  else if (form.message.length < 5 || form.message.length > 1000) error = "Write a message between 5 and 1,000 characters.";
  if (error) return res.render("report-form", { title: "Leave a found report", item: req.tagitem, form: form, error: error });

  const sql = "INSERT INTO reports (item_id, finder_name, contact, message) VALUES (?, ?, ?, ?)";
  db.query(sql, [req.tagitem.item_id, form.finder_name, form.contact, form.message], function (err) {
    if (err) return showerror(res, err);
    req.session.notice = "Report sent. The owner will see it when they log in.";
    res.redirect("/tag/" + req.tagitem.tag_code);
  });
});

// ---------- found reports (login needed) ----------

app.use("/reports", checklogin);

// only shows reports about your items
app.get("/reports", function (req, res) {
  const sql = `SELECT reports.*, items.name AS item_name FROM reports
               JOIN items ON reports.item_id = items.item_id
               WHERE items.user_id = ?
               ORDER BY reports.resolved, reports.created_at DESC`;
  db.query(sql, [req.session.user.id], function (err, reports) {
    if (err) return showerror(res, err);
    res.render("reports", { title: "Found reports", reports: reports });
  });
});

// dismiss: closes just this report
app.post("/reports/:id/close", function (req, res) {
  const sql = `UPDATE reports JOIN items ON reports.item_id = items.item_id
               SET reports.resolved = TRUE
               WHERE reports.report_id = ? AND items.user_id = ?`;
  db.query(sql, [req.params.id, req.session.user.id], function (err, result) {
    if (err) return showerror(res, err);
    if (result.affectedRows === 0) return notfound(res);
    req.session.notice = "Report dismissed.";
    res.redirect("/reports");
  });
});

// retrieved: marks the item safe and closes all its reports
app.post("/reports/:id/back", function (req, res) {
  const sql = `UPDATE items JOIN reports ON reports.item_id = items.item_id
               JOIN reports AS chosen ON chosen.item_id = items.item_id
               SET items.status = 'safe', reports.resolved = TRUE
               WHERE chosen.report_id = ? AND items.user_id = ?`;
  db.query(sql, [req.params.id, req.session.user.id], function (err, result) {
    if (err) return showerror(res, err);
    if (result.affectedRows === 0) return notfound(res);
    req.session.notice = "Nice, you got it back! The item is marked as safe.";
    res.redirect("/reports");
  });
});

// any other page
app.use(function (req, res) {
  notfound(res);
});

const port = process.env.PORT || 3000;
app.listen(port, function () {
  console.log("tagback is running at http://localhost:" + port);
});
