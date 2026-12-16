---
title: "OpenWealth Spring Boot Starter"
line: "Calls OpenWealth APIs from Spring Boot, minus the plumbing."
description: "An auto-configured client for the OpenWealth API standard (order placement, customer management, custody services), so consuming it is a dependency and a couple of properties."
hook: "Makes OpenWealth integration suspiciously easy."
status: alpha
date: 2025-04-24
platform: "Java, Spring Boot"
tech: [Java, Spring Boot]
github: https://github.com/acltabontabon/openwealth-spring-boot-starter
sample:
  lang: java
  code: |
    @Autowired
    private CustomerService customerService;

    Result<List<Customer>> result = customerService.customers().fetch();
---
