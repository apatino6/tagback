// ask before deleting
document.querySelectorAll("form[data-confirm]").forEach(function (form) {
  form.addEventListener("submit", function (event) {
    if (!confirm(form.dataset.confirm)) event.preventDefault();
  });
});

// print button on the item page
const print = document.getElementById("print");
if (print) {
  print.addEventListener("click", function () {
    window.print();
  });
}

// search box on your items, hides cards that don't match
const search = document.getElementById("search");
if (search) {
  const cards = document.querySelectorAll(".item-card");
  search.addEventListener("input", function () {
    const text = search.value.trim().toLowerCase();
    let shown = 0;
    cards.forEach(function (card) {
      card.hidden = !card.dataset.search.includes(text);
      if (!card.hidden) shown++;
    });
    document.getElementById("no-results").hidden = shown > 0;
  });
}

// every 20 seconds, check for new reports and show a popup if there's a new one
const badge = document.getElementById("badge");
if (badge) {
  setInterval(function () {
    fetch("/check")
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        if (!data) return;
        const before = Number(badge.dataset.count);
        badge.dataset.count = data.count;
        badge.textContent = data.count;
        badge.hidden = data.count === 0;
        if (data.count > before) showpopup("New found report about your " + data.latest + ".");
      })
      .catch(function () {});
  }, 20000);
}

// shows the popup for 12 seconds
function showpopup(text) {
  const popup = document.getElementById("popup");
  popup.textContent = text + " ";
  const link = document.createElement("a");
  link.href = "/reports";
  link.textContent = "View";
  popup.appendChild(link);
  popup.hidden = false;
  setTimeout(function () {
    popup.hidden = true;
  }, 12000);
}
