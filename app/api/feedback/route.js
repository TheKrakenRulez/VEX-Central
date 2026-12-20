import { NextResponse, after } from "next/server";

const RECIPIENT_EMAIL = "darshan.sambathv@gmail.com";

async function sendFeedbackEmail({ category, message, email, origin, referer }) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const payload = {
      _subject: `[VEX Central Feedback] ${category}`,
      _template: "table",
      _captcha: "false",
      Category: category,
      Message: message,
      "Sent At": new Date().toISOString(),
    };

    if (email) {
      payload.From = email;
      payload._replyto = email;
    }

    const response = await fetch(`https://formsubmit.co/ajax/${RECIPIENT_EMAIL}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Origin: origin,
        Referer: referer,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("FormSubmit error:", response.status, text);
      return;
    }

    const result = await response.json().catch(() => ({}));
    if (result?.success === "false" || result?.success === false) {
      console.error("FormSubmit rejected submission:", result);
    }
  } catch (error) {
    console.error("Feedback background email error:", error?.name === "AbortError" ? "Timed out" : error);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const category = typeof body?.category === "string" ? body.category.trim() : "General Feedback";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim() : "";

    if (!message) {
      return NextResponse.json(
        { error: "Please enter your feedback before submitting." },
        { status: 400 }
      );
    }

    const origin = request.headers.get("origin") || "https://vex-central.vercel.app";
    const referer = request.headers.get("referer") || `${origin}/`;

    // Respond immediately while Next.js completes the email send in the background
    after(() => sendFeedbackEmail({ category, message, email, origin, referer }));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Feedback API error:", error);
    return NextResponse.json(
      { error: "Could not submit feedback right now. Please try again." },
      { status: 500 }
    );
  }
}
