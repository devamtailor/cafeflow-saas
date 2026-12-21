# Task 01 — Product Creation & Update Validation Review

Review the CafeFlow-New multi-tenant SaaS application, specifically its product creation and update workflows.

Investigate how product validation currently works across the frontend, shared contracts and backend API.

Identify potential validation gaps involving:
- Empty product names.
- Invalid or negative prices.
- Invalid stock quantities.
- Missing category or store associations.
- Invalid variant and add-on data.

Do not modify unrelated functionality. Implement the smallest secure fixes, preserve tenant isolation, authorization and pricing rules, and add automated tests for the identified cases.
