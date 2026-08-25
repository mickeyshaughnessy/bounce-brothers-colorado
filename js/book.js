(function () {
  const form = document.getElementById("book-form");
  const warning = document.getElementById("park-warning");
  const success = document.getElementById("success-panel");
  const statusEl = document.getElementById("form-status");
  if (!form) return;

  const dateInput = form.elements.partyDate;
  if (dateInput) {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    const iso = y + "-" + m + "-" + d;
    dateInput.min = iso;
  }

  const parkPattern = /\bparks?\b/i;

  function mentionsPark() {
    const city = String(form.elements.city.value || "");
    const street = String(form.elements.street.value || "");
    const notes = String(form.elements.notes.value || "");
    const blob = `${city} ${street} ${notes}`;
    return city === "Other" || parkPattern.test(blob);
  }

  function refreshWarning() {
    const on = mentionsPark();
    warning.classList.toggle("is-on", on);
    warning.hidden = !on;
  }

  ["city", "street", "notes"].forEach((name) => {
    const el = form.elements[name];
    if (el) {
      el.addEventListener("input", refreshWarning);
      el.addEventListener("change", refreshWarning);
    }
  });
  refreshWarning();

  function setInvalid(el, invalid) {
    const field = el.closest(".field");
    if (field) field.classList.toggle("is-invalid", invalid);
    el.setAttribute("aria-invalid", invalid ? "true" : "false");
  }

  function validate() {
    let firstBad = null;
    const required = ["name", "phone", "email", "partyDate", "street", "city", "zip", "eventType"];
    required.forEach((name) => {
      const el = form.elements[name];
      const ok = el.checkValidity();
      setInvalid(el, !ok);
      if (!ok && !firstBad) firstBad = el;
    });
    return firstBad;
  }

  form.querySelectorAll("input, select, textarea").forEach((el) => {
    el.addEventListener("input", () => {
      if (el.closest(".field")?.classList.contains("is-invalid")) {
        setInvalid(el, !el.checkValidity());
      }
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const bad = validate();
    if (bad) {
      bad.focus();
      statusEl.textContent = "Please fill in the required fields.";
      statusEl.classList.add("is-on");
      statusEl.classList.remove("ok");
      return;
    }

    const payload = {
      name: form.elements.name.value.trim(),
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim(),
      partyDate: form.elements.partyDate.value,
      street: form.elements.street.value.trim(),
      city: form.elements.city.value,
      zip: form.elements.zip.value.trim(),
      eventType: form.elements.eventType.value,
      notes: form.elements.notes.value.trim(),
      submittedAt: new Date().toISOString(),
    };

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    statusEl.textContent = "Sending…";
    statusEl.classList.add("is-on");

    try {
      await fetch("/api/book", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      // Local server may be down; still show success as requested.
    }

    form.hidden = true;
    success.hidden = false;
    success.classList.add("is-on");
    statusEl.textContent = "";
    const heading = success.querySelector("h2");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus();
    }
  });
})();
