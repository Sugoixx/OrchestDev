# Graph Report - APP_SUIVI_WORKSPACE  (2026-04-26)

## Corpus Check
- 154 files · ~103,561 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 807 nodes · 1444 edges · 30 communities detected
- Extraction: 75% EXTRACTED · 25% INFERRED · 0% AMBIGUOUS · INFERRED: 355 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 30|Community 30]]
- [[_COMMUNITY_Community 73|Community 73]]
- [[_COMMUNITY_Community 74|Community 74]]
- [[_COMMUNITY_Community 75|Community 75]]
- [[_COMMUNITY_Community 76|Community 76]]
- [[_COMMUNITY_Community 77|Community 77]]
- [[_COMMUNITY_Community 78|Community 78]]
- [[_COMMUNITY_Community 79|Community 79]]
- [[_COMMUNITY_Community 80|Community 80]]
- [[_COMMUNITY_Community 81|Community 81]]
- [[_COMMUNITY_Community 82|Community 82]]
- [[_COMMUNITY_Community 83|Community 83]]

## God Nodes (most connected - your core abstractions)
1. `log()` - 30 edges
2. `broadcastAndInvalidate()` - 23 edges
3. `wrapEmailTemplate()` - 23 edges
4. `infoBox()` - 22 edges
5. `UnifiedFileService` - 21 edges
6. `CacheService` - 20 edges
7. `main()` - 20 edges
8. `getDateOnly()` - 16 edges
9. `ctaButton()` - 14 edges
10. `decrypt()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `connectDB()` --calls--> `log()`  [INFERRED]
  apps\backend\src\server.ts → apps\backend\src\config\logger.ts
- `postEncryptAll()` --calls--> `encryptAllSensitiveData()`  [INFERRED]
  apps\backend\src\modules\rgpd\rgpd.controller.ts → apps\backend\src\modules\rgpd\rgpd.service.ts
- `broadcastAndInvalidate()` --calls--> `invalidateStatsCache()`  [INFERRED]
  apps\backend\src\shared\services\broadcast.helper.ts → apps\backend\src\shared\services\statsCache.service.ts
- `connectDB()` --calls--> `log()`  [INFERRED]
  apps\backend\src\config\database.ts → apps\backend\src\config\logger.ts
- `verifyJwt()` --calls--> `initBridge()`  [INFERRED]
  apps\backend\src\config\jwt.ts → apps\backend\src\modules\auth\mobile-bridge.service.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.04
Nodes (92): clearSessionCookie(), getClientIp(), handleChangePassword(), handleCheckEmail(), handleConfirmDelete(), handleConfirmIdentity(), handleDeleteMe(), handleForgotPassword() (+84 more)

### Community 1 - "Community 1"
Cohesion: 0.04
Nodes (28): updateLastActivity(), getCacheStats(), InMemoryCacheStore, invalidateAllHttpCache(), invalidateHttpCache(), CacheService, getRedisClient(), connectDB() (+20 more)

### Community 2 - "Community 2"
Cohesion: 0.04
Nodes (20): authMiddleware(), authMiddleware(), authMiddlewareAsync(), isDeviceCheckExempt(), isPathAllowedForMfaSetup(), verifyDeviceExists(), findValidSession(), verifyMFASetup() (+12 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (37): handleGetMe(), decryptEmailIfNeeded(), getEmailSettings(), sendEmailNotification(), sendEmailWithAttachment(), decrypt(), decryptSensitiveFields(), encryptSensitiveFields() (+29 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (7): ClaudeProvider, getAiProvider(), getConfiguredAiProvider(), getEffectiveAiConfig(), OllamaProvider, PajeAnalyzerService, PsuAnalyzerService

### Community 5 - "Community 5"
Cohesion: 0.11
Nodes (30): checkBeforeChildDelete(), checkBeforeContractRevoke(), checkBeforeParentDelete(), checkBeforeScheduleApprove(), checkBeforeScheduleModify(), checkBillingObligations(), checkBillingStrict(), formatAmountCents() (+22 more)

### Community 6 - "Community 6"
Cohesion: 0.09
Nodes (30): checkout_branch(), commit_changes(), create_pull_request(), fetch_latest(), filter_relevant_files(), generate_branch_name(), get_changed_files(), get_current_branch() (+22 more)

### Community 7 - "Community 7"
Cohesion: 0.09
Nodes (10): calculateFileChecksum(), decryptFile(), deriveKey(), encryptFile(), verifyGitHubSignature(), serviceKeyOrAuth(), UnifiedFileService, decryptApiKey() (+2 more)

### Community 8 - "Community 8"
Cohesion: 0.07
Nodes (8): EventBus, appendJobEvent(), createJob(), MongoJobStore, InMemoryQueue, connectDB(), createAndQueueJob(), WorkerRunner

### Community 9 - "Community 9"
Cohesion: 0.08
Nodes (16): formatCurrency(), calculateClosingAmount(), calculateClosureWeeksForPeriod(), calculateEntryProrata(), calculateExitProrata(), calculateMonthsBetweenDates(), calculatePricing(), calculateProrata() (+8 more)

### Community 10 - "Community 10"
Cohesion: 0.2
Nodes (31): approvedInscriptionRepresentantEmail(), clearWebsiteUrlCache(), ctaButton(), familyCodeBox(), familyCodeRegeneratedEmail(), formatCurrencyEmail(), getCurrentTenantKey(), getWebsiteUrls() (+23 more)

### Community 11 - "Community 11"
Cohesion: 0.11
Nodes (26): broadcastAndInvalidate(), broadcastAttendanceUpdate(), broadcastChildContractUpdate(), broadcastChildUpdate(), broadcastDailyLogUpdate(), broadcastFinancialInfoUpdate(), broadcastInscriptionUpdate(), broadcastInvoiceUpdate() (+18 more)

### Community 12 - "Community 12"
Cohesion: 0.09
Nodes (11): BullMQQueue, parseRedisUrl(), getQueueHealth(), initInvoiceQueueProcessor(), JobQueue, updateJobProgress(), isPlainObject(), redactValue() (+3 more)

### Community 13 - "Community 13"
Cohesion: 0.16
Nodes (14): ActiveBacklog, all_tasks_completed(), classify_task(), discover_next_backlog(), ensure_active_backlog(), explain_non_actionable(), next_archive_path(), parse_backlog() (+6 more)

### Community 14 - "Community 14"
Cohesion: 0.3
Nodes (10): analyzeSuspiciousActivity(), calculateUserRiskScore(), detectCreditFraud(), detectExcessiveDecryption(), detectFailedLogins(), detectMassDataAccess(), detectSuspiciousIpChanges(), generateAlertId() (+2 more)

### Community 15 - "Community 15"
Cohesion: 0.16
Nodes (4): countWeeklyHalfDays(), getEffectiveWeeklyHalfDays(), getMonthlyHours(), getWeeklyHours()

### Community 16 - "Community 16"
Cohesion: 0.29
Nodes (10): checkCafDataUpdates(), checkPajeBaremesFreshness(), checkServicePublicVerifiedDate(), comparePajeAmounts(), extractTablePrices(), fetchDatasetInfo(), fetchLatestCmgRecords(), parseFrenchDate() (+2 more)

### Community 17 - "Community 17"
Cohesion: 0.4
Nodes (9): getModuleRegistry(), getPlatformDb(), invalidateModuleRegistryCache(), isModuleActiveForTenant(), removeTenantModuleOverride(), resolveModulesForTenant(), seedModuleRegistry(), setTenantModuleOverride() (+1 more)

### Community 30 - "Community 30"
Cohesion: 1.0
Nodes (1): Async coding orchestrator worker package.

### Community 73 - "Community 73"
Cohesion: 1.0
Nodes (1): Check if the given path is a git repository.

### Community 74 - "Community 74"
Cohesion: 1.0
Nodes (1): Check if the working tree is clean (no uncommitted changes).

### Community 75 - "Community 75"
Cohesion: 1.0
Nodes (1): Get the current branch name.

### Community 76 - "Community 76"
Cohesion: 1.0
Nodes (1): Fetch latest changes from remote.

### Community 77 - "Community 77"
Cohesion: 1.0
Nodes (1): Checkout a branch, optionally creating it.

### Community 78 - "Community 78"
Cohesion: 1.0
Nodes (1): Stage all changes and commit. Returns the commit hash.

### Community 79 - "Community 79"
Cohesion: 1.0
Nodes (1): Push the branch to origin.

### Community 80 - "Community 80"
Cohesion: 1.0
Nodes (1): Create a GitHub PR using gh CLI. Returns the PR URL if successful.

### Community 81 - "Community 81"
Cohesion: 1.0
Nodes (1): Generate a safe branch name from task info.

### Community 82 - "Community 82"
Cohesion: 1.0
Nodes (1): Wrap a git operation with error handling.

### Community 83 - "Community 83"
Cohesion: 1.0
Nodes (1): # TODO: Real code edits would go here (coder agent)

## Knowledge Gaps
- **26 isolated node(s):** `Return an active BACKLOG.md, promoting the next numbered backlog if needed.`, `Git operations for the orchestrator worker.`, `Check if the given path is a git repository.`, `Check if the working tree is clean.`, `Return changed, staged, deleted, renamed, and untracked paths.` (+21 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 30`** (2 nodes): `__init__.py`, `Async coding orchestrator worker package.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 73`** (1 nodes): `Check if the given path is a git repository.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 74`** (1 nodes): `Check if the working tree is clean (no uncommitted changes).`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 75`** (1 nodes): `Get the current branch name.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 76`** (1 nodes): `Fetch latest changes from remote.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 77`** (1 nodes): `Checkout a branch, optionally creating it.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 78`** (1 nodes): `Stage all changes and commit. Returns the commit hash.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 79`** (1 nodes): `Push the branch to origin.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 80`** (1 nodes): `Create a GitHub PR using gh CLI. Returns the PR URL if successful.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 81`** (1 nodes): `Generate a safe branch name from task info.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 82`** (1 nodes): `Wrap a git operation with error handling.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 83`** (1 nodes): `# TODO: Real code edits would go here (coder agent)`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getDateOnly()` connect `Community 5` to `Community 16`, `Community 1`, `Community 9`?**
  _High betweenness centrality (0.124) - this node is a cross-community bridge._
- **Why does `log()` connect `Community 1` to `Community 8`, `Community 12`, `Community 4`, `Community 7`?**
  _High betweenness centrality (0.123) - this node is a cross-community bridge._
- **Why does `updateLastActivity()` connect `Community 1` to `Community 2`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 28 inferred relationships involving `log()` (e.g. with `connectDB()` and `connectDB()`) actually correct?**
  _`log()` has 28 INFERRED edges - model-reasoned connections that need verification._
- **Are the 3 inferred relationships involving `broadcastAndInvalidate()` (e.g. with `broadcastCollectionUpdate()` and `invalidateStatsCache()`) actually correct?**
  _`broadcastAndInvalidate()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Return an active BACKLOG.md, promoting the next numbered backlog if needed.`, `Git operations for the orchestrator worker.`, `Check if the given path is a git repository.` to the rest of the system?**
  _26 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._