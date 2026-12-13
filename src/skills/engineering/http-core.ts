/**
 * HTTP status codes: the official meaning (RFC 9110 and friends), when an
 * engineer would actually use one, and, kept in its own field, a second
 * opinion that is not a fact about anything.
 */

export interface Status {
  code: number;
  name: string;
  /** What the specification says. */
  meaning: string;
  /** When you would send it, or what it usually means when you receive it. */
  use: string;
  /** The deadpan line. Presentation only. */
  feeling: string;
  /** Where it's defined, when not RFC 9110. */
  spec?: string;
  /** Not in common use, or not a standard code at all. */
  rare?: boolean;
}

export const CLASSES: Record<number, { label: string; meaning: string }> = {
  1: { label: "1xx Informational", meaning: "The request was received and is still being processed." },
  2: { label: "2xx Success", meaning: "The request was received, understood and accepted." },
  3: { label: "3xx Redirection", meaning: "More action is needed, usually going somewhere else." },
  4: { label: "4xx Client error", meaning: "The request is wrong or can't be fulfilled as sent." },
  5: { label: "5xx Server error", meaning: "The request looked fine; the server failed to handle it." },
};

export const STATUSES: Status[] = [
  { code: 100, name: "Continue", meaning: "The headers were fine; send the body.", use: "Answers Expect: 100-continue before a large upload, so a client doesn't send gigabytes to a server about to refuse them.", feeling: "Go on. I'm listening. Mostly." },
  { code: 101, name: "Switching Protocols", meaning: "The server is changing to the protocol the client asked for in Upgrade.", use: "The handshake that turns an HTTP connection into a WebSocket.", feeling: "This conversation is moving to a different app." },
  { code: 103, name: "Early Hints", meaning: "Headers sent ahead of the final response.", use: "Lets the browser start preloading CSS and fonts while the server is still thinking.", feeling: "Spoilers, before the actual answer.", spec: "RFC 8297" },

  { code: 200, name: "OK", meaning: "The request succeeded. The body depends on the method.", use: "The default for a successful GET, or a POST/PUT that returns something.", feeling: "Somehow, it worked." },
  { code: 201, name: "Created", meaning: "The request created a new resource.", use: "After a POST that creates something. Send a Location header pointing to it.", feeling: "Another thing now exists." },
  { code: 202, name: "Accepted", meaning: "Accepted for processing, but not done yet.", use: "Async jobs: return 202 and a way to check the status later.", feeling: "Noted. It will be looked at. Eventually. Possibly." },
  { code: 203, name: "Non-Authoritative Information", meaning: "Success, but a proxy changed the response.", use: "Rare. A transforming proxy saying the body isn't exactly what the origin sent.", feeling: "Technically accurate, editorially adjusted.", rare: true },
  { code: 204, name: "No Content", meaning: "Success, and there is no body.", use: "A DELETE, or a PUT/PATCH whose client doesn't need the result back.", feeling: "Success, but emotionally unavailable." },
  { code: 205, name: "Reset Content", meaning: "Success; the client should reset the view, such as clearing a form.", use: "Rare in APIs.", feeling: "Done. Please forget this ever happened.", rare: true },
  { code: 206, name: "Partial Content", meaning: "Here is the byte range you asked for.", use: "Range requests: resumable downloads, video seeking.", feeling: "You only wanted part of it. Relatable." },
  { code: 207, name: "Multi-Status", meaning: "Several results for several operations, in the body.", use: "WebDAV, and batch APIs that report per-item outcomes.", feeling: "Some of it worked. Read the fine print.", spec: "RFC 4918" },
  { code: 208, name: "Already Reported", meaning: "Members already listed earlier in this multi-status response.", use: "WebDAV bindings. You will probably never send it.", feeling: "As previously mentioned in my last email.", spec: "RFC 5842", rare: true },
  { code: 226, name: "IM Used", meaning: "The response is a delta applied to the current instance.", use: "Delta encoding. Almost nobody uses it.", feeling: "Here are the changes. Figure out the rest.", spec: "RFC 3229", rare: true },

  { code: 300, name: "Multiple Choices", meaning: "There are several representations to choose from.", use: "Rare; content negotiation usually picks for you.", feeling: "Too many options. Choice paralysis, but HTTP.", rare: true },
  { code: 301, name: "Moved Permanently", meaning: "The resource has a new permanent URL, in Location.", use: "Renamed pages and domain moves. Browsers cache it hard, and may turn POST into GET.", feeling: "It has moved on. You should too." },
  { code: 302, name: "Found", meaning: "The resource is temporarily at another URL.", use: "Short-lived redirects, such as after login. Clients may change POST to GET; use 303 or 307 to be explicit.", feeling: "Temporarily elsewhere. Do not read into it." },
  { code: 303, name: "See Other", meaning: "Fetch the result from another URL, with GET.", use: "After a form POST, redirect to a result page so a refresh doesn't resubmit.", feeling: "Not here. Ask that page over there." },
  { code: 304, name: "Not Modified", meaning: "Your cached copy is still current.", use: "Conditional GET with If-None-Match or If-Modified-Since. No body.", feeling: "Nothing has changed. Nothing ever changes." },
  { code: 307, name: "Temporary Redirect", meaning: "Repeat the same request at another URL, for now.", use: "Like 302, but the method and body must stay the same.", feeling: "Same request, different door." },
  { code: 308, name: "Permanent Redirect", meaning: "Repeat the same request at another URL, from now on.", use: "Like 301, but the method and body must stay the same. Good for API moves.", feeling: "Moved for good, luggage included." },

  { code: 400, name: "Bad Request", meaning: "The server can't or won't process the request because of a client error.", use: "Malformed JSON, missing fields, invalid parameters. Say which in the body.", feeling: "What exactly were you trying to do?" },
  { code: 401, name: "Unauthorized", meaning: "Authentication is missing or failed. Despite the name, it's about identity.", use: "No token, an expired token, a bad signature. Send WWW-Authenticate.", feeling: "Who are you?" },
  { code: 402, name: "Payment Required", meaning: "Reserved for future use.", use: "Not standardised. Some APIs use it for billing limits.", feeling: "Reserved since 1997. The future is still pending.", rare: true },
  { code: 403, name: "Forbidden", meaning: "The server understood and refuses. Authenticating again won't help.", use: "Authenticated but not allowed. Some servers send 404 instead, to hide that it exists.", feeling: "I know who you are. Still no." },
  { code: 404, name: "Not Found", meaning: "There is nothing at this URL, or the server won't admit there is.", use: "Unknown resource or route.", feeling: "Much like my work-life balance." },
  { code: 405, name: "Method Not Allowed", meaning: "The resource exists, but not for this method.", use: "A DELETE on a read-only endpoint. Send an Allow header listing what works.", feeling: "Right door. Wrong way of knocking." },
  { code: 406, name: "Not Acceptable", meaning: "No representation matches the Accept headers.", use: "The client wants XML; the server only speaks JSON.", feeling: "Your expectations cannot be met." },
  { code: 407, name: "Proxy Authentication Required", meaning: "Like 401, but the proxy wants credentials.", use: "Corporate proxies.", feeling: "The middleman would also like to know who you are." },
  { code: 408, name: "Request Timeout", meaning: "The server gave up waiting for the client to finish sending.", use: "Slow or stalled clients. Not about slow servers; that's 504.", feeling: "You took too long. The server moved on." },
  { code: 409, name: "Conflict", meaning: "The request conflicts with the resource's current state.", use: "Edit conflicts, duplicate unique keys, version mismatches.", feeling: "Two engineers had different ideas." },
  { code: 410, name: "Gone", meaning: "It was here, it was removed on purpose, and it isn't coming back.", use: "Deliberately retired resources. Tells crawlers to stop asking.", feeling: "It's not you. It's been deleted." },
  { code: 411, name: "Length Required", meaning: "The server needs a Content-Length header.", use: "Servers that won't accept chunked uploads.", feeling: "Please state the size of your problem." },
  { code: 412, name: "Precondition Failed", meaning: "A condition in the request headers was false.", use: "If-Match with an old ETag: optimistic locking stopped a lost update.", feeling: "Your assumptions were outdated." },
  { code: 413, name: "Content Too Large", meaning: "The body is larger than the server will accept.", use: "Upload limits. Formerly Payload Too Large.", feeling: "That's a lot. Too much, in fact." },
  { code: 414, name: "URI Too Long", meaning: "The URL is longer than the server will read.", use: "Usually a GET that should have been a POST.", feeling: "That URL has a whole biography in it." },
  { code: 415, name: "Unsupported Media Type", meaning: "The body's format isn't supported.", use: "Wrong or missing Content-Type, such as form data sent to a JSON endpoint.", feeling: "I don't read that format. Or that tone." },
  { code: 416, name: "Range Not Satisfiable", meaning: "The requested byte range is outside the resource.", use: "Resuming a download past the end of the file.", feeling: "You asked for a part that doesn't exist." },
  { code: 417, name: "Expectation Failed", meaning: "The Expect header can't be met.", use: "Rare: a server refusing Expect: 100-continue.", feeling: "Lower your expectations. The server did.", rare: true },
  { code: 418, name: "I'm a teapot", meaning: "The server refuses to brew coffee because it is a teapot.", use: "An April Fools' joke from 1998 that never left. Reserved, not for real APIs.", feeling: "Finally, an honest server.", spec: "RFC 2324, RFC 9110 §15.5.19" },
  { code: 421, name: "Misdirected Request", meaning: "This server can't answer for this host.", use: "HTTP/2 connection reuse across hosts gone wrong.", feeling: "Wrong server. Right request. Awkward." },
  { code: 422, name: "Unprocessable Content", meaning: "The syntax is fine, the content isn't.", use: "Validation errors: well-formed JSON with an invalid email or a negative age.", feeling: "Grammatically correct. Factually concerning." },
  { code: 423, name: "Locked", meaning: "The resource is locked.", use: "WebDAV locks; sometimes used for resources being edited elsewhere.", feeling: "Someone else is in there.", spec: "RFC 4918" },
  { code: 424, name: "Failed Dependency", meaning: "This failed because an earlier request it depended on failed.", use: "WebDAV and batch operations.", feeling: "It wasn't my fault. It was upstream's.", spec: "RFC 4918" },
  { code: 425, name: "Too Early", meaning: "The server won't risk a request that might be replayed.", use: "TLS 1.3 early data.", feeling: "Not before coffee.", spec: "RFC 8470", rare: true },
  { code: 426, name: "Upgrade Required", meaning: "Switch to another protocol and try again.", use: "A server that requires a newer protocol version.", feeling: "Have you tried updating?" },
  { code: 428, name: "Precondition Required", meaning: "The request must be conditional.", use: "Force clients to send If-Match so they can't overwrite each other blindly.", feeling: "Prove you read the latest version first.", spec: "RFC 6585" },
  { code: 429, name: "Too Many Requests", meaning: "Rate limit exceeded.", use: "Throttling. Send Retry-After so clients know when to come back.", feeling: "Calm down.", spec: "RFC 6585" },
  { code: 431, name: "Request Header Fields Too Large", meaning: "The headers, or one of them, are too large.", use: "Usually a cookie that has been growing for years.", feeling: "Your cookies have become a lifestyle.", spec: "RFC 6585" },
  { code: 451, name: "Unavailable For Legal Reasons", meaning: "Blocked because of a legal demand.", use: "Court orders and government censorship. Named after Fahrenheit 451.", feeling: "Legal has entered the chat.", spec: "RFC 7725" },

  { code: 500, name: "Internal Server Error", meaning: "Something unexpected went wrong on the server.", use: "Unhandled exceptions. Log the details; don't send a stack trace to the client.", feeling: "A meeting will be scheduled." },
  { code: 501, name: "Not Implemented", meaning: "The server doesn't support the method at all.", use: "An unknown HTTP method. Not for features you haven't built yet; that's 404 or 405.", feeling: "It's on the roadmap. The roadmap is fictional." },
  { code: 502, name: "Bad Gateway", meaning: "A gateway or proxy got an invalid response from upstream.", use: "The load balancer is fine; the app behind it crashed or answered garbage.", feeling: "Someone else's problem. Probably." },
  { code: 503, name: "Service Unavailable", meaning: "The server can't handle the request right now.", use: "Overload or maintenance. Send Retry-After.", feeling: "The infrastructure is having a moment." },
  { code: 504, name: "Gateway Timeout", meaning: "A gateway or proxy didn't hear back from upstream in time.", use: "Slow databases, slow downstream APIs, timeouts set too short.", feeling: "Eventually consistent disappointment." },
  { code: 505, name: "HTTP Version Not Supported", meaning: "The server doesn't support this HTTP version.", use: "Rare.", feeling: "That version of you is no longer supported.", rare: true },
  { code: 506, name: "Variant Also Negotiates", meaning: "Content negotiation is misconfigured into a loop.", use: "Rare.", feeling: "It's negotiating with itself. It's losing.", spec: "RFC 2295", rare: true },
  { code: 507, name: "Insufficient Storage", meaning: "The server can't store what's needed to complete the request.", use: "Full disks, quotas.", feeling: "The disk is full. So is my calendar.", spec: "RFC 4918" },
  { code: 508, name: "Loop Detected", meaning: "The server found an infinite loop while processing.", use: "WebDAV.", feeling: "The server found an infinite loop while processing. The server found…", spec: "RFC 5842", rare: true },
  { code: 510, name: "Not Extended", meaning: "Further extensions to the request are required.", use: "Obsolete.", feeling: "Needs more. Unclear what.", spec: "RFC 2774", rare: true },
  { code: 511, name: "Network Authentication Required", meaning: "You need to log in to the network first.", use: "Captive portals: hotel and airport Wi-Fi.", feeling: "Please accept the hotel Wi-Fi terms to continue existing.", spec: "RFC 6585" },
];

export const BY_CODE = new Map(STATUSES.map((s) => [s.code, s]));

export type HttpQuery = { kind: "all" } | { kind: "code"; code: number } | { kind: "class"; digit: number } | { kind: "search"; text: string };

/** `/http`, `/http 418`, `/http 4xx`, `/http teapot`. */
export function parseHttpArgs(args: readonly string[]): HttpQuery {
  const text = args.join(" ").trim().toLowerCase();
  if (text === "" || text === "all") return { kind: "all" };
  const code = /^(?:http\s*)?(\d{3})$/.exec(text);
  if (code) return { kind: "code", code: Number(code[1]) };
  const cls = /^([1-5])(?:xx|\*\*|\.\.)$/.exec(text);
  if (cls) return { kind: "class", digit: Number(cls[1]) };
  return { kind: "search", text };
}

export function search(text: string): Status[] {
  const q = text.trim().toLowerCase();
  if (!q) return STATUSES;
  return STATUSES.filter((s) => String(s.code).startsWith(q) || `${s.name} ${s.meaning} ${s.use}`.toLowerCase().includes(q));
}
