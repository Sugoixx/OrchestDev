# Graph Report - APP_SUIVI_WORKSPACE  (2026-04-26)

## Corpus Check
- 180 files · ~113,189 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 907 nodes · 1629 edges · 42 communities detected
- Extraction: 74% EXTRACTED · 26% INFERRED · 0% AMBIGUOUS · INFERRED: 417 edges (avg confidence: 0.8)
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
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]
- [[_COMMUNITY_Community 20|Community 20]]
- [[_COMMUNITY_Community 21|Community 21]]
- [[_COMMUNITY_Community 23|Community 23]]
- [[_COMMUNITY_Community 24|Community 24]]
- [[_COMMUNITY_Community 25|Community 25]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 90|Community 90]]
- [[_COMMUNITY_Community 91|Community 91]]
- [[_COMMUNITY_Community 92|Community 92]]
- [[_COMMUNITY_Community 93|Community 93]]
- [[_COMMUNITY_Community 94|Community 94]]
- [[_COMMUNITY_Community 95|Community 95]]
- [[_COMMUNITY_Community 96|Community 96]]
- [[_COMMUNITY_Community 97|Community 97]]
- [[_COMMUNITY_Community 98|Community 98]]
- [[_COMMUNITY_Community 99|Community 99]]
- [[_COMMUNITY_Community 100|Community 100]]
- [[_COMMUNITY_Community 101|Community 101]]
- [[_COMMUNITY_Community 102|Community 102]]
- [[_COMMUNITY_Community 103|Community 103]]
- [[_COMMUNITY_Community 104|Community 104]]
- [[_COMMUNITY_Community 105|Community 105]]

## God Nodes (most connected - your core abstractions)
1. `log()` - 30 edges
2. `main()` - 29 edges
3. `broadcastAndInvalidate()` - 23 edges
4. `wrapEmailTemplate()` - 23 edges
5. `infoBox()` - 22 edges
6. `UnifiedFileService` - 21 edges
7. `CacheService` - 20 edges
8. `getDateOnly()` - 16 edges
9. `ensure_active_backlog()` - 15 edges
10. `ctaButton()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `getBatchUnbilledAttendance()` --calls--> `getDateOnly()`  [INFERRED]
  apps\backend\src\shared\services\billing-check.service.ts → apps\backend\src\shared\utils\date.ts
- `broadcastAndInvalidate()` --calls--> `invalidateStatsCache()`  [INFERRED]
  apps\backend\src\shared\services\broadcast.helper.ts → apps\backend\src\shared\services\statsCache.service.ts
- `verifyJwt()` --calls--> `authMiddlewareAsync()`  [INFERRED]
  apps\backend\src\config\jwt.ts → apps\backend\src\shared\middlewares\auth.middleware.ts
- `handleGetMe()` --calls--> `decrypt()`  [INFERRED]
  apps\backend\src\modules\auth\auth.controller.ts → apps\backend\src\shared\utils\encryption.ts
- `handleDeleteMe()` --calls--> `anonymizeEntity()`  [INFERRED]
  apps\backend\src\modules\auth\auth.controller.ts → apps\backend\src\modules\rgpd\rgpd.service.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.03
Nodes (95): ClaudeProvider, authMiddleware(), clearSessionCookie(), getClientIp(), handleChangePassword(), handleCheckEmail(), handleConfirmDelete(), handleConfirmIdentity() (+87 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (20): updateLastActivity(), getCacheStats(), InMemoryCacheStore, invalidateAllHttpCache(), invalidateHttpCache(), CacheService, getRedisClient(), run_debate_gate() (+12 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (40): checkout_branch(), commit_changes(), create_pull_request(), fetch_latest(), filter_relevant_files(), generate_branch_name(), get_changed_files(), get_current_branch() (+32 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (40): handleForgotPassword(), handleGetMe(), requestPasswordReset(), decryptEmailIfNeeded(), getEmailSettings(), sendEmailNotification(), sendEmailWithAttachment(), decrypt() (+32 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (15): connectDB(), disconnectDB(), formatTimestamp(), log(), getStats(), handleGetCleanupStats(), handleRunCleanup(), postRun() (+7 more)

### Community 5 - "Community 5"
Cohesion: 0.1
Nodes (6): getAiProvider(), getConfiguredAiProvider(), getEffectiveAiConfig(), OllamaProvider, PajeAnalyzerService, PsuAnalyzerService

### Community 6 - "Community 6"
Cohesion: 0.14
Nodes (33): approvedInscriptionRepresentantEmail(), clearWebsiteUrlCache(), ctaButton(), familyCodeBox(), familyCodeRegeneratedEmail(), formatCurrencyEmail(), getCurrentTenantKey(), getWebsiteUrls() (+25 more)

### Community 7 - "Community 7"
Cohesion: 0.09
Nodes (19): calculateFileChecksum(), decryptFile(), deriveKey(), encryptFile(), collectChangedFiles(), createGitHubWebhookDelivery(), deliveryIdFromHeaders(), fallbackDeliveryId() (+11 more)

### Community 8 - "Community 8"
Cohesion: 0.11
Nodes (26): broadcastAndInvalidate(), broadcastAttendanceUpdate(), broadcastChildContractUpdate(), broadcastChildUpdate(), broadcastDailyLogUpdate(), broadcastFinancialInfoUpdate(), broadcastInscriptionUpdate(), broadcastInvoiceUpdate() (+18 more)

### Community 9 - "Community 9"
Cohesion: 0.14
Nodes (19): ActiveBacklog, all_tasks_completed(), classify_task(), discover_next_backlog(), ensure_active_backlog(), explain_non_actionable(), next_archive_path(), numbered_backlog_completed() (+11 more)

### Community 10 - "Community 10"
Cohesion: 0.09
Nodes (11): BullMQQueue, parseRedisUrl(), getQueueHealth(), initInvoiceQueueProcessor(), JobQueue, updateJobProgress(), isPlainObject(), redactValue() (+3 more)

### Community 11 - "Community 11"
Cohesion: 0.18
Nodes (19): getDateOnly(), createEntry(), getAttendanceByHour(), getChildrenWithSchedules(), getDashboardStats(), getSectionDistribution(), getStaffPresentToday(), getTodayAttendance() (+11 more)

### Community 12 - "Community 12"
Cohesion: 0.1
Nodes (5): EventBus, appendJobEvent(), InMemoryJobStore, MongoJobStore, InMemoryQueue

### Community 13 - "Community 13"
Cohesion: 0.09
Nodes (9): getFlags(), isFeatureEnabled(), rolloutBucket(), isMaintenanceMode(), maintenanceMiddleware(), getPlanLimits(), loadLimitsFromDB(), getPrompt() (+1 more)

### Community 14 - "Community 14"
Cohesion: 0.11
Nodes (14): calculateClosingAmount(), calculateClosureWeeksForPeriod(), calculateEntryProrata(), calculateExitProrata(), calculateMonthsBetweenDates(), calculatePricing(), calculateProrata(), calculateProrataFromHalfDays() (+6 more)

### Community 15 - "Community 15"
Cohesion: 0.16
Nodes (12): apply_coder_operations(), CoderResult, is_allowed_file(), normalize_relative_path(), read_existing(), require_text(), CodeContext, match_pattern() (+4 more)

### Community 16 - "Community 16"
Cohesion: 0.17
Nodes (7): MongoRepositoryStore, createRepositoryConfig(), deriveRepositoryName(), normalizeEnabledTriggers(), normalizeOptionalString(), normalizeRequiredString(), InMemoryRepositoryStore

### Community 17 - "Community 17"
Cohesion: 0.3
Nodes (10): analyzeSuspiciousActivity(), calculateUserRiskScore(), detectCreditFraud(), detectExcessiveDecryption(), detectFailedLogins(), detectMassDataAccess(), detectSuspiciousIpChanges(), generateAlertId() (+2 more)

### Community 18 - "Community 18"
Cohesion: 0.16
Nodes (4): countWeeklyHalfDays(), getEffectiveWeeklyHalfDays(), getMonthlyHours(), getWeeklyHours()

### Community 19 - "Community 19"
Cohesion: 0.25
Nodes (12): checkBeforeChildDelete(), checkBeforeContractRevoke(), checkBeforeParentDelete(), checkBeforeScheduleApprove(), checkBeforeScheduleModify(), checkBillingObligations(), checkBillingStrict(), formatAmountCents() (+4 more)

### Community 20 - "Community 20"
Cohesion: 0.29
Nodes (10): checkCafDataUpdates(), checkPajeBaremesFreshness(), checkServicePublicVerifiedDate(), comparePajeAmounts(), extractTablePrices(), fetchDatasetInfo(), fetchLatestCmgRecords(), parseFrenchDate() (+2 more)

### Community 21 - "Community 21"
Cohesion: 0.4
Nodes (9): getModuleRegistry(), getPlatformDb(), invalidateModuleRegistryCache(), isModuleActiveForTenant(), removeTenantModuleOverride(), resolveModulesForTenant(), seedModuleRegistry(), setTenantModuleOverride() (+1 more)

### Community 23 - "Community 23"
Cohesion: 0.46
Nodes (7): check_acceptance_criteria(), contains_placeholder(), finding(), read_diff(), reduce_decision(), review_diff(), summarize_diff()

### Community 24 - "Community 24"
Cohesion: 0.6
Nodes (5): authMiddleware(), authMiddlewareAsync(), isDeviceCheckExempt(), isPathAllowedForMfaSetup(), verifyDeviceExists()

### Community 25 - "Community 25"
Cohesion: 0.67
Nodes (2): getFixedT(), i18nMiddleware()

### Community 37 - "Community 37"
Cohesion: 1.0
Nodes (1): Async coding orchestrator worker package.

### Community 90 - "Community 90"
Cohesion: 1.0
Nodes (1): Stage selected files and commit. Returns the commit hash.

### Community 91 - "Community 91"
Cohesion: 1.0
Nodes (1): Push the branch to origin.

### Community 92 - "Community 92"
Cohesion: 1.0
Nodes (1): Create a GitHub PR with gh CLI, or explicitly opt into mock mode.

### Community 93 - "Community 93"
Cohesion: 1.0
Nodes (1): Generate a safe branch name from task info.

### Community 94 - "Community 94"
Cohesion: 1.0
Nodes (1): Wrap a git operation with error handling.

### Community 95 - "Community 95"
Cohesion: 1.0
Nodes (1): Check if the given path is a git repository.

### Community 96 - "Community 96"
Cohesion: 1.0
Nodes (1): Check if the working tree is clean (no uncommitted changes).

### Community 97 - "Community 97"
Cohesion: 1.0
Nodes (1): Get the current branch name.

### Community 98 - "Community 98"
Cohesion: 1.0
Nodes (1): Fetch latest changes from remote.

### Community 99 - "Community 99"
Cohesion: 1.0
Nodes (1): Checkout a branch, optionally creating it.

### Community 100 - "Community 100"
Cohesion: 1.0
Nodes (1): Stage all changes and commit. Returns the commit hash.

### Community 101 - "Community 101"
Cohesion: 1.0
Nodes (1): Push the branch to origin.

### Community 102 - "Community 102"
Cohesion: 1.0
Nodes (1): Create a GitHub PR using gh CLI. Returns the PR URL if successful.

### Community 103 - "Community 103"
Cohesion: 1.0
Nodes (1): Generate a safe branch name from task info.

### Community 104 - "Community 104"
Cohesion: 1.0
Nodes (1): Wrap a git operation with error handling.

### Community 105 - "Community 105"
Cohesion: 1.0
Nodes (1): # TODO: Real code edits would go here (coder agent)

## Knowledge Gaps
- **32 isolated node(s):** `Return an active BACKLOG.md, promoting the next numbered backlog if needed.`, `Git operations for the orchestrator worker.`, `Check if the given path is a git repository.`, `Check if the working tree is clean.`, `Return changed, staged, deleted, renamed, and untracked paths.` (+27 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 25`** (4 nodes): `i18n.ts`, `i18n.ts`, `getFixedT()`, `i18nMiddleware()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 37`** (2 nodes): `__init__.py`, `Async coding orchestrator worker package.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 90`** (1 nodes): `Stage selected files and commit. Returns the commit hash.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 91`** (1 nodes): `Push the branch to origin.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 92`** (1 nodes): `Create a GitHub PR with gh CLI, or explicitly opt into mock mode.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 93`** (1 nodes): `Generate a safe branch name from task info.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 94`** (1 nodes): `Wrap a git operation with error handling.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 95`** (1 nodes): `Check if the given path is a git repository.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 96`** (1 nodes): `Check if the working tree is clean (no uncommitted changes).`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 97`** (1 nodes): `Get the current branch name.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 98`** (1 nodes): `Fetch latest changes from remote.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 99`** (1 nodes): `Checkout a branch, optionally creating it.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 100`** (1 nodes): `Stage all changes and commit. Returns the commit hash.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 101`** (1 nodes): `Push the branch to origin.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 102`** (1 nodes): `Create a GitHub PR using gh CLI. Returns the PR URL if successful.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 103`** (1 nodes): `Generate a safe branch name from task info.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 104`** (1 nodes): `Wrap a git operation with error handling.`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 105`** (1 nodes): `# TODO: Real code edits would go here (coder agent)`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getDateOnly()` connect `Community 11` to `Community 1`, `Community 19`, `Community 20`, `Community 14`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Why does `log()` connect `Community 4` to `Community 1`, `Community 10`, `Community 5`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Why does `updateLastActivity()` connect `Community 1` to `Community 0`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Are the 28 inferred relationships involving `log()` (e.g. with `startServer()` and `connectDB()`) actually correct?**
  _`log()` has 28 INFERRED edges - model-reasoned connections that need verification._
- **Are the 25 inferred relationships involving `main()` (e.g. with `.get()` and `OrchestratorState`) actually correct?**
  _`main()` has 25 INFERRED edges - model-reasoned connections that need verification._
- **Are the 3 inferred relationships involving `broadcastAndInvalidate()` (e.g. with `broadcastCollectionUpdate()` and `invalidateStatsCache()`) actually correct?**
  _`broadcastAndInvalidate()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Return an active BACKLOG.md, promoting the next numbered backlog if needed.`, `Git operations for the orchestrator worker.`, `Check if the given path is a git repository.` to the rest of the system?**
  _32 weakly-connected nodes found - possible documentation gaps or missing edges._