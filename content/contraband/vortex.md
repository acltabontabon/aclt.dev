---
title: "Vortex"
line: "Turns a vague load requirement into a k6 run and a verdict."
description: "A local-first performance workbench: start from your service's OpenAPI spec, describe the traffic you're worried about, and it runs a real k6 workload on your machine, then says whether the result can be trusted."
hook: "Know what your service can actually handle."
status: alpha
date: 2026-09-01
platform: "Runs locally, with Java 25 and k6"
tech: [Java, Spring Boot, k6]
github: https://github.com/acltabontabon/vortex
liveUrl: https://aclt.dev/vortex/
actionLabel: "Visit the site"
accentDark: "#5fd6c9"
shots:
  - src: /images/contraband/vortex/evidence.webp
    label: "A verdict"
    alt: "Vortex's result for an average-load run: it passed its objectives, but the evidence is marked not valid because the load generator couldn't offer the load it was asked to."
  - src: /images/contraband/vortex/define.webp
    label: "A workload"
    alt: "Vortex composing a spike workload: a jump from 30 to 110 requests per second, with the operation mix and its preview."
  - src: /images/contraband/vortex/breakpoint.webp
    label: "A breakpoint"
    alt: "Vortex finding a breakpoint: objectives first violated at 160 requests per second, the highest compliant level at 140, with latency and resource readings."
---
