---
title: "Isalin"
line: "Annotate a Spring method, get its result translated."
description: "A thin layer over the Google Cloud Translation API for Spring Boot: put @Translate on a method and what it returns comes back translated, whether text, lists or documents."
hook: "Google Translate, minus the boilerplate."
status: stable
date: 2023-11-04
platform: "Java 17+, Spring Boot 3"
tech: [Java]
github: https://github.com/acltabontabon/isalin
sample:
  lang: java
  code: |
    @Translate(from = Language.ENGLISH, to = Language.FILIPINO)
    public String getGreetings() {
      return "Hello world!";
    }
---
