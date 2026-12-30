import {createPodium} from './podium.js';
import {createV2Competition} from './v2-competition.js';
import {createCompetitionRanking} from './competition-ranking.js';
import {readCompanions} from './companions.js';
import {createPlayerDuels,createVirtualDuels,virtualDuelId,rankingTarget,rememberTarget,takeTarget,duelErrorKey} from '../campaign/player-duels.js';
import {createPlayerCard} from './player-card.js';
import {createDailyAttemptStorage} from '../persistence/daily-attempt-storage.js';
import {createAdventurePosition} from './adventure-position.js';
import {createDailyPushClient,setupDailyPushSettings,pushContext,capturePushSettingsReturn,canOpenAppSettings} from './daily-push.js';
import {createSocialPushClient,setupSocialPushSettings,createInboxSeenMarker} from './social-push.js';
import {setupNotificationSettings} from './notification-settings.js';
import {createAdventurePodiumClient} from './adventure-podium-notifications.js';
import {setupAppUpdates} from './app-updates.js';
import {createShareDialog,discoveryUrl,friendsShareUrlFor,adventureShareMilestone,tryNativeShare,tryCopyShare} from './lumen-share.js';
import {createCircleClient,setupCircles,readCircleToken,privateCirclesEnabled} from './circles.js';
import {createQuotaLedger,constellationOrdinals,discoveryQuestIds,activationReached,attemptQuotaKind,quotaDecision,quotasApply} from '../campaign/premium-quota.js';
import {createCommerceClient,premiumSurfaceVisible} from '../persistence/commerce.js';
import {createCommerceJournal,priceFromLabel} from '../analytics/commerce-journal.js';
import {createScreenJournal,screenFor} from '../analytics/screen-journal.js';
import {audienceOptedOut,setAudienceOptOut,audiencePlatform,attemptClosure} from '../analytics/audience.js';
import {createSignupFunnel,signupResultDetail} from '../analytics/signup-funnel.js';
import {captureFirstTouch,createAttributionSender,insideLumenApp,takePendingLink} from '../analytics/attribution.js';
import {smartLinkUrl} from '../analytics/acquisition.js';
import {createGuestJourney,automatedBrowser,guestEntry,journeyErrorKind} from '../analytics/guest-journey.js';
import {createAccountInvite,createInvitePacing,inviteMomentFor,renderInvite,INVITE_SOURCES} from './account-invite.js';
import {createChallengeInvite,createChallengeInviteMemory,challengeInviteMoment,CHALLENGE_INVITE_KEY} from './challenge-invite.js';
import {commitQuestCommand as commitGuestQuestCommand} from '../persistence/quest-command.js';
import {createPremiumStats} from './premium-stats.js';
import {createSevenDays} from './seven-days.js';
import {consumeInstallRequest,installationChannel,PLAY_STORE_URL,requestedInstallCopy,installGuestWarning} from './install-request.js';
import {pwaFirstOpenEligible,createPwaFirstOpen} from './pwa-first-open.js';
import {readNativeAuthLinkResult,scrubNativeAuthLinkError,authLinkMessage} from '../persistence/auth-link-result.js';
import {createPasswordRecoveryFlow,passwordRecoveryView} from './password-recovery.js';
import {createAnalyticsNavigation} from './analytics-navigation.js';
import {analyticsPlayers,buildAnalyticsDashboard,renderAnalyticsDashboard,revealAnalyticsQuest} from './analytics-dashboard.js';
import {renderPlayerDirectory,renderPlayerSessions,rememberSessionExpansion} from './cockpit-sessions.js';
import {DIFFICULTY_LABELS,qualifyDifficulty} from "../campaign/difficulty.js";
import {readQuestView} from "../campaign/quest-view.js";
import {QUEST_MILESTONES,questLearningRules,questPerformanceRecord,questBadgeQualification} from "../campaign/quest-rules.js";
import {questRewardDefinition} from "../campaign/quest-rewards.js";
import {applyQuestVictory} from "../campaign/quest-victory.js";
import {inheritsQuestRecord,questRecordLabel,questRecordTime,renderRecordResult} from './personal-records.js';
import {questReviewModel} from './quest-review.js';
import {reviewNeighbour,bindReviewNavigation} from './quest-review-navigation.js';
import {attemptTiming,officialResult,mergeOfficialTimes} from '../campaign/official-time.js';
import {RANKING_PENALTIES,rankedTime} from '../campaign/ranking.js';
import {addDays,createDailyClient,dailyBounds,dailyQuest,parisDay} from '../campaign/daily-challenge.js';
import {dailyErrorMessage,formatDailyDate,formatRemaining,renderDailyBoard,renderDailyWeek,formatWeekRange} from './daily-view.js';
import {summarizeWeek,weekMonday,weekNavigation} from '../campaign/daily-week.js';
import {setupDailyRecaps} from './daily-recaps.js';
import {createStoreReview,storeReviewAskedAt,STORE_REVIEW_KEY} from './store-review.js';
import {createNativeUpdate,POLICY_URL} from './native-update.js';
import {createFriendsShareMemory,createFriendsSharePrompt,friendsShareDue,FRIENDS_SHARE_KEY,FRIENDS_SHARE_SESSION_KEY} from './friends-share.js';
import {setupDailyMorning} from './daily-morning.js';
import {setupReminderInvite} from './reminder-invite.js';
import {createDailyPopups,createRetryDelays,watchDialogs,withTimeout,DAILY_READ_TIMEOUT_MS,DISCOVERY_RETRY_MS} from './daily-popups.js';
import {officialTimingSupported,refreshOfficialTimingSupport} from '../persistence/official-time.js';
import {createRankingClient} from '../persistence/ranking.js';
import {applyStillness,createModulePauses,guardPausedCalls} from '../persistence/module-pauses.js';
import {createServiceLoad,governServiceCalls} from '../persistence/service-load.js';
import {createGuestRanking,GUEST_AUTH_KEY} from '../persistence/guest-ranking.js';
import {commitLegacyVictoryCommand as commitGuestLegacyVictory} from '../persistence/legacy-command.js';
import {setupSocialHub} from './social-hub.js';
import {renderAnalyticsEngagement} from './analytics-engagement.js';
import {renderScreenAdoption,screenAdoptionDays} from './analytics-screens.js';
import {renderPushRetention} from './analytics-push.js';
import {renderActivityCockpit,ACTIVITY_DEFAULTS,SIMULATED_QUOTAS} from './analytics-activity.js';
import {renderQuotaPlayers,quotaPlayersArgs,quotaPlayersState,QUOTA_PLAYERS_DEFAULTS} from './analytics-quota-players.js';
import {renderVersionHealth} from './analytics-versions.js';
import {renderCriticalIncidents} from './critical-incidents.js';
import {renderHealthCockpit} from './health-cockpit.js';
import {createPerformanceSampler} from '../analytics/performance-sampler.js';
import {duelFromChallenge,duelFromSentRow,renderDuelCard,renderDuelRow,renderChallengeHistory,renderFriendReceived,renderFriendSent} from '../campaign/duel-view.js';
import {buildChallengeHistory,createChallengeArchive,historyWhen,FINISHED_PAGE} from '../campaign/challenge-history.js';
import {createSocialNotifications,forgetNotificationHistory} from './social-notifications.js';
import {createRankingView} from './ranking.js';
import {createVictoryPresentation} from './victory-presentation.js';
import {CELEBRATION_CONFIG,createCelebration,rewardSlots,remarkableRewards,rankSummary,celebrationLevel} from './victory-celebration.js';
import {masteryAttemptSummary,masteryAttemptLine,masteryAttemptNote,masteryConditionLabel} from './mastery-attempt.js';
import {streakVisual,lostStreak} from "../campaign/streak-visual.js";
import {DAILY_LIGHT_STREAK_ENABLED} from "../campaign/feature-flags.js";
import {createV2Shell,setupV2MySpace,isV2Visible,isV2StableReveal} from "./v2-shell.js";
import {learningStep, dragLearningStep, learningAllows} from "../game/learning.js";
import {createAnalytics,attemptAnalyticsProperties} from "../analytics/events.js";
import {setupCredits} from "./credits.js";
import {createHintTestSuite} from "../testing/hint-tests.js";
import {createDiagnostics} from "../testing/diagnostics.js";
import {applyApprovedDeviceRecovery} from "../persistence/approved-device-recovery.js";
import {createLongPressGuardian} from './long-press-guardian.js';
import {createGestureClickSuppression} from './gesture-click-suppression.js';
import {buildIncidentInvestigation,incidentAlerts,renderIncidentInvestigation} from './incident-investigation.js';
import {createLocalPersistence} from "../persistence/local.js";
import {currentCatalogueOrigin} from '../campaign/catalogue-origin.js';
import {canonicalAttemptToResume,nextCanonicalAtLegacyBoundary,preserveAttemptSnapshot} from '../campaign/campaign-resume.js';
import {installVerifiedQuestResets} from '../persistence/quest-reset-install.js';
import {createCloudPersistence} from "../persistence/cloud.js";
import {guestAccountSeed,preserveGuestBeforeHydration,guestNeedsReconciliation,guestAcquisitionRecoveryEligible,guestSignupSeed} from '../persistence/guest-account.js';
import {storageReport,archiveRecoveryBackups,maintainRecoveryBackups,measureLocalStorage} from '../persistence/storage-maintenance.js';
import {reconcileDailyIntoCloudProfile} from "../persistence/daily-hydration.js";
import {isNetworkFailure,isServerOutage,cloneConfirmedProfile,preserveRecoverySnapshot,CLOUD_PROFILE_FIELDS,backupAndVerifyProfile,backupIfUnchanged,archiveCanonicalStartMetadata,loadVerifiedProfile,confirmVerifiedProfile,restoreIntoEmptyGuestStorage,restoreRicherCloudProfile,reconcileCloudAchievementsDurably,achievementRecoveryDiagnostic,reconciliationFailureDiagnostic,hydrationFailureDiagnostic,cloudSafelyCoversLocal,sameCloudProfile,initializeCloudProfile,initializeCloudProfileFromHandoff,compareAndSwapCloudProfile,installCloudProfileLocally,reconcileDominantLocalProfile,reconcileCompatibleCloudProfiles,reconcilePlayerAcquisitions} from "../persistence/cloud-profile.js";
import {LUMEN_SUPABASE_URL,LUMEN_SUPABASE_KEY} from "../persistence/config.js";
import {CAT,LEVELS} from "../campaign/catalogue.js";
import {playableQuest,playableQuestCount} from "../campaign/playable-quests.js";
import {nextCanonicalQuest} from '../campaign/playable-navigation.js';
import {extendedSequentialCount,extendedQuestLimit} from "../campaign/extended-boundary.js";
import {generatedQuestReward,generatedAdventureRewards} from "../campaign/generated-rewards.js";
import {generatedQuestProgress} from "../campaign/generated-progression.js";
import {adminCatalogueTree,adminCanonicalCatalogueTree} from "../campaign/admin-catalogue.js";
import {mapConstellationRange,generatedMapSummary} from "../campaign/generated-map.js";
import {installQaScenario,activeQaScenario,qaScenarioPremium,qaChapterScenarios,qaScenarioSeenChapters} from "../campaign/qa-scenarios.js";
import {CONTENT_CONSTELLATIONS,CONTENT_PACKS,EXPANSION_CONTENT,contentMapModel,hasPackAccess,packForLegacyQuest,contentAccessForLegacyQuest,preserveStartedAdventureAccess,withPremiumPacks} from "../campaign/content.js";
import {createSkyNavigation,skySelection} from "./sky-navigation.js";
import {createV2Sky} from "./v2-sky.js";
import {SKY_GUIDE_KEY,readSkyGuide,writeSkyGuide,skyGuideModel,renderSkyGuide} from "./v2-sky-guide.js";
import {chapterTransitionDue,earnedChaptersMap,chapterSeenKey,chapterOfSky,chapterById} from '../campaign/chapters.js';
import {chapterEnding,celestialEnding} from './chapter-ending.js';
import {chapterIIPreviewMap} from '../campaign/chapter-ii-staging.js';
import {createChapterCelebration} from './chapter-celebration.js';
import {createPlayInvitation,playInvitationContext,playInvitationMayAsk,markPlayInvitationAsked,markPlayInvitationAnswered,playInvitationPaused,playNativeReportDue,readPlayInvitation,reportPlayInvitationEvent} from './play-invitation.js';
import {mountPlayInvitation} from './play-invitation-panel.js';
import {createGoogleDirect,googleDirectEnabled,googleDirectSupported} from './google-direct.js';
import {createV2Play} from "./v2-play.js";
import {createV2PlayHome} from "./v2-play-home.js";
import {createV2Hints} from './v2-hints.js';
import {installV2Dismiss} from "./v2-dismiss.js";
import {astronomicalDisplayShape} from "./astronomical-shapes.js";
import {verifiedAstronomicalFigure} from "./astronomical-catalogue.js";
import {astronomicalReferenceSvg,astronomicalPrimarySvg,expansionDrawing} from "./astronomical-reference-svg.js";
import {expansionFigures} from "../campaign/expansion-figure-store.js";
import {REVEAL_STEPS} from "../campaign/expansion-figures.js";
import {createExpansionCardDialog} from "./expansion-card-dialog.js";
import {setSecondaryStarsLabel} from "./quest-secondary-stars.js";
import {LUMEN_META,CAMPAIGN6_ORDER,CAMPAIGN_SIZE_SCHEDULE,SKY_TARGET,CONSTELLATIONS,CONSTELLATION_GRID_COUNTS,badgeDefs} from "../campaign/data.js";
import {performanceEligibility,speedTargetSeconds,localCalendarDay,performanceAttempt,badgeCooldownRemaining,badgeCooldownLabel} from "../campaign/performance.js";
import {qualifyingStartedAt,recordQualifyingStart,withQualifyingStart,abandonConfirmModel,markQualifiedStart} from "../campaign/qualification-window.js";
import {challengeAttemptClosed,challengeEligibility,challengeResumePlan,challengeSnapshot,createChallengeClient,normalizeChallengeName,validChallengeName} from "../campaign/social-challenge.js";
import {challengeQuestLabel,resolveChallengeQuest} from "../campaign/canonical-challenges.js";
import {createFriendsClient,escapeSocialHtml,friendErrorMessage,friendsOnly,renderFriendRows,renderFriendSearchRows,friendSearchQuery,friendSearchReady,FRIEND_SEARCH_PAGES} from '../campaign/social-friends.js';
import {realSkyQuestList,canonicalDisplayForLegacy,canonicalScopeProgress,canonicalCampaignComplete,canonicalQuestMilestone,canonicalQuestList,canonicalAdventureSummary,canonicalQuestByOrdinal,canonicalQuestById,canonicalPackQuests,canonicalConstellationQuests,canonicalQuestForLegacy,canonicalNextUnsolved,canonicalCampaignQuestDecision,canonicalInsertedQuestDecision,unlockedAdventureProgress} from "../campaign/canonical-quests.js";
import {acknowledgeCanonicalVictory,questIsCompleted} from "../persistence/canonical-progress.js";
import {loadCommittedCanonicalAttempt} from '../persistence/canonical-command.js';
import {classifyCanonicalRecoveryError} from '../persistence/canonical-recovery-errors.js';
import {replayCanonicalVictoryOutbox} from "../persistence/canonical-outbox.js";
import {configureCommandSession,inspectCommandOutboxes,exportCommandStorage,createDurableCanonicalVictoryOutbox,commitCanonicalVictoryViaLedger as commitCanonicalVictory,commitLegacyVictoryCommand,submitWalletCommand} from '../persistence/coordinated-command-adapters.js';
import {createCloudRetryScheduler} from "../persistence/cloud-retry-scheduler.js";
import {legacyCommandsSupported,loadCommittedLegacyAttempt,replayLegacyVictoryOutbox} from "../persistence/legacy-command.js";
import {rememberLegacyAck,findLegacyAck} from "../persistence/legacy-ack-memo.js";
import {pendingNavigationProfile} from "../persistence/pending-navigation.js";
import {createPlayReviewNavigation,hasPlayReviewAttempt,playReviewQuestDecision,switchPlayReviewAttempt} from "../persistence/play-review-navigation.js";
import {rememberVerifiedOfflineOwner,clearVerifiedOfflineOwner,isVerifiedOfflineOwner,preparedOfflineUser} from '../persistence/offline-verified-owner.js';
import {gridCellsAlongSegment} from './drag-grid-path.js';
import {replayWalletCommand} from '../persistence/coordinated-command-adapters.js';
import {gameplayDomainState} from '../persistence/gameplay-sync.js';
import {createOutboxHealthReporter,LOCAL_STORAGE_LIMIT_BYTES} from "../persistence/outbox-health.js";
import {buildReportSnapshot} from './report-snapshot.js';
import {createMyReports} from './my-reports.js';
import {createGroupRanking} from './group-ranking.js';
import {mountFeedbackInbox} from './feedback-inbox.js';
import {appendPlayerDates} from './cockpit-dates.js';
import {playerHealth} from './player-health.js';
import {createDiagnosticReporter,mapCloudDiagnostic,installDiagnosticListeners,diagnosticErrorKind} from '../persistence/diagnostic-reporter.js';
import {createSyncPresentation} from "../persistence/sync-presentation.js";
import {walletCommandsSupported,recoverWalletCacheDurably} from "../persistence/wallet-command.js";
import {applyLegacyVictory} from "../campaign/legacy-victory.js";
import {createCampaign,sequentialCount,campaignQuestCount,isCampaignFinalQuest,isCampaignComplete,constellationQuestIndices,constellationGridRange,chapterForGrid,milestoneFor,skyStarsForGrid,bonusChallengeFor,challengeFor,constellationCheckpoint,constellationStateForEarned,starsAwardedForGrid} from "../campaign/progression.js";
import {createGameEngine} from "../game/engine.js";
import {createAttemptEngine,ATTEMPT_STATES,attemptOperationId} from "../game/attempt-engine.js";
import {officialRecordTime} from '../campaign/official-time.js';
import {localDateKey,dateOffsetKey,formatDuration} from "../ui/format.js";
import {streakFromDates,dailyState,cycleDay,qualifiesDailyActivity,grantDaily} from "../campaign/daily-engagement.js";
import {createOnboardingPreferences} from "./onboarding-preferences.js";
import {celestialScope,masteryDrawing,captureCelestialProgress,celestialTransition,questHasMissingBadges,nextIncompleteBadgeQuest,firstQuestToPerfect} from './celestial-progress.js';
import {milkyWaySvg,gildDrawing} from './celestial-effects.js';
import {createCelestialCelebration} from './celestial-celebration.js';
import {createTutorial} from "./tutorial.js";
import {captureSupportCopy} from '../persistence/support-capture.js';
import {mountSupportPanel,mountSupportDossier,mountSupportLookup} from './support-panel.js';
import {mountAdventureAccess} from './adventure-access-panel.js';
import {masteryUnlockCandidates,claimMasteryUnlocks} from './mastery-unlock.js';
import {adventureOfferModel,mountAdventureOffer,purchaseProgressMessage,updateAdventureOfferMastery,mainSkyOffer} from './adventure-offer.js';
import {purchaseThanksModel,showPurchaseThanks} from './purchase-thanks.js';
import {createLumenDialog} from './lumen-dialog.js';
import {createSupportQuickSend} from './support-quick-send.js';
import {captureNativeVersion,readNativeUpdate} from '../persistence/native-version.js';
import {playMasteryPrelude} from './mastery-prelude.js';
import {createMenuPause} from './menu-pause.js';
import {PLAY_CHECKOUT_AVAILABLE,playCheckoutOpen,createForegroundRecovery,createPlayPriceLoader,getPlayPurchaseService,verifyPlayPurchase,buyWithPlay,restorePlayPurchases,toPlayProductId,findOwnedPlayPurchase,playOwnershipMessage,playOwnershipSummary} from '../persistence/play-billing.js';
import {rememberPlayAppLaunch,isPlayDistributedApp,stripeCheckoutAvailable,stripeAccountRequired,startStripeCheckout,stripeSessionStatus,restoreStripePurchases,consumeCheckoutReturn,waitForStripeConfirmation,stripeMessage} from '../persistence/stripe-checkout.js';
import {SKY_PRODUCT_ID,SKY_UPGRADE_PRODUCT_IDS,PREMIUM_PRODUCT_ID,isMainSkyProduct} from '../campaign/store-catalogue.js';
import {setupToggletips,setupExclusiveSections} from "./toggletip.js";
import {createBetaFeedback,buildFeedbackContext,feedbackSessionId,newClientRef} from "./beta-feedback.js";
import {buildFeedbackJournal,createAutoIncidentReporter} from "../persistence/feedback-journal.js";
import {createSound} from "./sound.js";
import {claimFirstWelcome,createFirstWelcome} from './first-welcome.js';

import {civilDay, dailyPresentation, seasonalCopy, seasonalMessageKey} from '../campaign/seasonal-events.js';
import {dailySkin, dailySkinPeriod} from '../campaign/daily-skins.js';
import {applyDailySkinResult, playDailySkinVictory} from './daily-skin.js';
import {createDailyGuestClient} from '../acquisition/daily-guest.js';
import {ACCOUNT_LOCALE_FIELD,createTranslator,publishedLocale} from './i18n.js';
import {guidedConflictCopy} from './guided-conflict-copy.js';
import {adventureDisplayName} from './adventure-copy.js';
import {constellationDisplayName} from '../campaign/constellation-facts.js';
import {learningCopy,lessonText} from './learning-copy.js';
import {createPackedStorage} from '../persistence/packed-storage.js';
// #1279: every read and write of this module goes through the packed storage, which
// returns the exact original text and packs only values too large for the browser.
const localStorage=createPackedStorage(()=>globalThis.localStorage);
// #1241: read before Mon ciel is first drawn (that draw marks its swipe hint as seen).
// A player who already knew Mon ciel on this device (its swipe hint was shown before
// the welcome existed) or on this account (badges hint seen) is not welcomed again.
const skyKnownAtBoot=(()=>{try{return localStorage.getItem('lumenV2SkySwipeSeen')==='1'}catch{return false}})();

export function startGameScreen({localePreference,previewDay=null,t:initialTranslation=localePreference?.translator().t??createTranslator().t}={}){
let badgeJourney=null;
let localeWrite=null;
let translate=initialTranslation;
let seasonalDay=previewDay??civilDay(),seasonalClockOffset=0;
// #1530: what exists only in the published languages (legal pages, links, event names).
const contentLocale=()=>publishedLocale(localePreference?.locale??'fr');
const t=(key,params,options)=>seasonalCopy(translate(key,params,options),key,seasonalDay,contentLocale());
function refreshSeasonalSkin(day=seasonalDay){
 seasonalDay=day;
 const presentation=dailyPresentation(day,contentLocale());
 const skin=presentation.event?.skin;
 document.body.dataset.seasonal=skin?.id??'';
 document.body.style.setProperty('--seasonal-accent',skin?.accent??'currentColor');
 document.body.style.setProperty('--seasonal-decoration',JSON.stringify(skin?.decoration??''));
 // Update only seasonal labels. A full translation pass would overwrite dynamic
 // daily status (already played, pending result) with its fallback copy.
 for(const [attribute,dataset,target] of [['data-game-text','gameText',null],['data-game-label','gameLabel','aria-label'],['data-game-title','gameTitle','title']]){
  for(const node of document.querySelectorAll('['+attribute+']')){
   const key=node.dataset[dataset];if(!seasonalMessageKey(key))continue;
   if(target)node.setAttribute(target,t(key));else node.textContent=t(key);
  }
 }
}
// Local clock only, no additional daily discovery or Supabase requests. Server
// discovery below supplies the authoritative day; an active run retains its day.
let seasonalClockDay=civilDay();
if(!previewDay){
 setInterval(()=>{const day=civilDay(new Date(Date.now()+seasonalClockOffset));if(day!==seasonalClockDay){seasonalClockDay=day;refreshSeasonalSkin(day)}},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){seasonalClockDay=civilDay(new Date(Date.now()+seasonalClockOffset));refreshSeasonalSkin(seasonalClockDay)}});
}
function translateGameCopy(){
 const manifest=document.querySelector('link[rel="manifest"]');
 if(manifest){
  const locale=contentLocale();
  const path=locale==='en'||locale==='es'?'/manifest-'+locale+'.webmanifest':'/manifest.webmanifest';
  if(manifest.getAttribute('href')!==path)manifest.setAttribute('href',path);
 }
 if(localePreference)document.documentElement.lang=localePreference.locale;
 for(const node of document.querySelectorAll("[data-game-text]"))node.textContent=t(node.dataset.gameText);
 for(const node of document.querySelectorAll("[data-game-label]"))node.setAttribute("aria-label",t(node.dataset.gameLabel));
 for(const node of document.querySelectorAll("[data-game-title]"))node.title=t(node.dataset.gameTitle);
 for(const node of document.querySelectorAll("[data-game-placeholder]"))node.placeholder=t(node.dataset.gamePlaceholder);
 // #945: the loaded build label (set first by build-version.js) follows the language.
 const build=document.querySelector('meta[name="lumen-build"]')?.content.trim(),buildLabel=document.getElementById("lumenAccountVersion");
 if(build&&buildLabel){buildLabel.textContent=t('app.buildVersion',{build});buildLabel.title=t('app.buildLoaded',{build})}
 for(const link of document.querySelectorAll("[data-game-href-en]")){
  link.dataset.gameHrefFr??=link.getAttribute('href');
  const locale=contentLocale();
  link.href=locale==='en'?link.dataset.gameHrefEn:locale==='es'?(link.dataset.gameHrefEs??link.dataset.gameHrefEn):link.dataset.gameHrefFr;
 }
}
translateGameCopy();refreshSeasonalSkin();
document.getElementById('accountSwitchHold')?.classList.remove('localizing');
setSecondaryStarsLabel((lit,count)=>t('sky.secondaryStars',{lit,count}));
// #748: the presentation page links to /?install=1. Read once and removed from the URL
// before anything else reads it, so the first-visit welcome still plays.
const lumenInstallRequested=consumeInstallRequest(window);
// #820: read a native e-mail link verdict before the Auth SDK consumes the URL.
// A failed link's error parameters are removed; a verified recovery link opens
// the password editor even if the SDK event arrives late.
// #848: the Android launcher's native version (fragment), read once and removed from the URL.
// #1507: the origin of a first arrival, read before anything else writes on this device or
// cleans the address. Once in the Android application, the content asked for before the
// installation (a challenge, the Défi du jour) opens, a single time.
const PENDING_LINK=(()=>{
 try{
  const url=new URL(location.href),app=insideLumenApp(window);
  if(window!==window.top||url.pathname!=='/'||url.searchParams.has('qa')||
   ['code','token_hash','lumen_confirm'].some(k=>url.searchParams.has(k))||/access_token=/.test(url.hash))return null;
  captureFirstTouch({win:window,app});
  const asked=['challenge','circle','daily'].some(k=>url.searchParams.has(k)),pending=app||asked?takePendingLink({storage:localStorage,hash:url.hash}):null;
  if(/(^#|&)lumen-referrer=/.test(url.hash)){
   const tail=url.hash.slice(1).split('&').filter(item=>item&&!item.startsWith('lumen-referrer=')).join('&');
   history.replaceState(history.state,'',url.pathname+url.search+(tail?'#'+tail:''));
  }
  if(!pending||asked||url.search)return null;
  location.replace(pending);return pending;
 }catch{return null}
})();
const LUMEN_NATIVE_VERSION=captureNativeVersion({location,history,storage:sessionStorage});
// #1034: relaunched by the Android app from its notification settings.
const PUSH_SETTINGS_RETURNED=capturePushSettingsReturn({location,history});
const bootAuthLink=(()=>{try{
 const result=readNativeAuthLinkResult(location.href);
 if(result?.status==='error')scrubNativeAuthLinkError(window);
 if(result?.status==='verified'&&result.kind==='recovery')sessionStorage.setItem('lumenPasswordRecoveryPending','1');
 return result;
}catch{return null}})();
// #820 (field test 20/11): a native link opened in an already open Lumen window
// (installed app or PWA link capturing) only changes the fragment, so the page
// is not reloaded and neither Lumen nor the Auth SDK reads #access_token. Reload
// once: the link is then handled exactly like a fresh opening.
window.addEventListener('hashchange',()=>{try{if(readNativeAuthLinkResult(location.href))location.reload()}catch{}});
// #820: a branded link (?lumen_confirm=…) is verified by cloud.js later; remember
// its kind so a neutral « vérification » state is shown instead of the game.
// Declared early: auth UI sync may run before the recovery helpers below.
let authLinkWatchdog=null,passwordRecoveryFlowInstance=null;
const bootBrandedLinkKind=(()=>{try{const params=new URL(location.href).searchParams;return params.get('lumen_confirm')?(params.get('type')==='recovery'?'recovery':'signup'):null}catch{return null}})();
const firstWelcomeEligible=!PENDING_LINK&&(()=>{try{return claimFirstWelcome(localStorage,new URL(location.href))}catch{return false}})();
let firstWelcome=null;
let adminAnalytics=null;
const qaParams=new URL(location.href).searchParams;
const qaMode=qaParams.get("qa")==="new"?"new":null;
const qaActive=qaMode==="new";
// #1109: the shipped interface is a delivery constant, never a network read. A slow,
// failed or offline lumen_ux_v2_public read can no longer show V1. Only the local
// legacy browser harness (scripts/cdp-client.mjs) keeps the pre-release V1 shell.
const qaFresh=qaActive&&qaParams.get("qaFresh")==="1";
if(qaFresh){
 Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(key=>key?.startsWith("lumenQa")).forEach(key=>localStorage.removeItem(key));
 // A prepared scenario replaces the empty QA profile (src/campaign/qa-scenarios.js).
 installQaScenario(localStorage,qaParams.get("qaScenario"));
 history.replaceState(null,"",location.pathname+"?"+(()=>{const p=new URLSearchParams(location.search);p.delete("qaFresh");p.delete("qaScenario");return p.toString()})()+location.hash);
}
const qaScenario=qaActive?activeQaScenario(localStorage):null;
const qaKey=suffix=>qaActive?"lumenQa"+suffix:suffix;
// #730: remember a Play app launch (no Stripe there) and take the Stripe return cue once.
rememberPlayAppLaunch(window);
let stripeCheckoutReturn=consumeCheckoutReturn(window);
const {normalizeSequentialProgress,solvedCount,exactSkyScoreForSolvedPrefix,ensureSkyScore,skyStarsEarned,challengeRewardKeys,constellationProgress,constellationLitAt,awards,performanceRun,savePerformance}=createCampaign(()=>lumenProgress,()=>saveLumenProgress(),()=>({...capturedTiming(),activeGameSeconds,assistanceUsed:!!attemptEngine.snapshot()?.assistanceUsed,mistakeCommitted:!!attemptEngine.snapshot()?.mistakeCommitted,qualifying:!!attemptEngine.snapshot()?.qualifying}),()=>canonicalQuestList());
let verifiedOfflineOwnerId=null;
// #847: the backend can be unreachable while navigator.onLine stays true (Wi-Fi
// without Internet, data without signal, TWA). Such a verified transport failure
// counts as offline; it never authenticates anyone or bypasses the owner proof.
let networkUnavailable=false,networkProbeTimer=null,networkReloadPending=false;
// While set, this page reads navigator.onLine as false (instance property), so
// every module applies its existing offline rules. The real browser value stays
// readable through the prototype getter for the reconnection probe.
function browserOnline(){
 try{const getter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(navigator),'onLine')?.get;return getter?getter.call(navigator)!==false:true}catch{return true}
}
const unreachableOnLine=()=>false;
function setNetworkUnavailable(value){
 networkUnavailable=!!value;
 try{
  if(networkUnavailable)Object.defineProperty(navigator,'onLine',{configurable:true,get:unreachableOnLine});
  else if(Object.getOwnPropertyDescriptor(navigator,'onLine')?.get===unreachableOnLine)delete navigator.onLine;
 }catch{}
}
let refreshAdventureOffer=null;
// #865: last server whole-sky progress/offer, scoped to its account.
let mainSkyProgress={owner:null,data:null};
let cloudProfileReady=false,cloudProfileTimer=null,cloudProfileBusy=false,cloudProfileDirty=false,cloudProfileBaseline=null,cloudProfileInFlight=null,cloudProfileFailure=null;
let cloudHydrationGeneration=0;
configureCommandSession(()=>({userId:lumenUser?.id,client:lumenSupabase,generation:cloudHydrationGeneration}),{onIssue:issue=>recordCloudDiagnostic('command_cache_storage',{reason:issue.kind})});
let canonicalOutboxNotice=null;
// #1010: true while an outbox still holds a retryable victory (set by refreshCanonicalOutboxNotice).
let outboxRetryWanted=false;
let legacyVictoryBusy=false,legacyCommandInFlight=false,legacyVictoryRetry=null;
let pendingVictoryView=null;
let pendingNavigationEntries=[],syncPresentationOwner=null;
const shownPendingVictories=new Set();
let autoIncidentReporter=null;
let diagnosticEnabled=false,diagnosticOwner=null,diagnosticClient=null,diagnosticPending=false,guidedDiagnosticTrace=null;
let supportSession=null;
const diagnosticChoiceKey='lumenDiagnosticChoiceV1';
function diagnosticContext(){
 const ua=navigator.userAgent||'';
 return {userId:lumenUser?.id,client:lumenSupabase,enabled:diagnosticEnabled&&diagnosticOwner===lumenUser?.id&&diagnosticClient===lumenSupabase&&!qaActive,
  version:document.getElementById('lumenAccountVersion')?.textContent||'unknown',
  platform:/Android/i.test(ua)?(window.matchMedia?.('(display-mode: standalone)').matches?'android-pwa':'android-web'):/Windows|Macintosh|Linux/i.test(ua)?'desktop':'other',
  browser:/Firefox\//i.test(ua)?'firefox':/Chrome|Chromium|Edg\//i.test(ua)?'chromium':/Safari\//i.test(ua)?'safari':'other'};
}
const performanceChoiceKey='lumenPerformanceChoiceV1';
function performanceChoice(userId){
 try{return typeof userId==='string'&&localStorage.getItem(performanceChoiceKey)===userId}catch{return false}
}
function performanceContext(){
 const base=diagnosticContext();
 return {...base,enabled:base.enabled&&performanceChoice(base.userId)&&!['127.0.0.1','localhost','::1'].includes(location.hostname),
  platform:base.platform==='android-web'&&document.referrer.startsWith('android-app://')?'android-twa':base.platform,
  network:navigator.connection?.effectiveType||'unknown',version:appVersion()};
}
const performanceSampler=createPerformanceSampler({env:window,context:performanceContext,origin:LUMEN_SUPABASE_URL,
 send:(owner,version,metrics)=>owner.client.rpc('lumen_record_performance_sample',{
  p_version:version,p_platform:owner.platform,p_browser:owner.browser,p_network:owner.network,p_metrics:metrics
 })});
function renderPerformanceChoice(){
 const input=document.getElementById('performanceConsent'),owner=diagnosticContext();
 if(input){input.checked=owner.enabled&&performanceChoice(owner.userId);input.disabled=!owner.enabled;}
 performanceSampler.refresh();
}
const performanceConsent=document.getElementById('performanceConsent');
if(performanceConsent)performanceConsent.onchange=()=>{
 const owner=diagnosticContext();
 try{
  if(performanceConsent.checked&&owner.enabled)localStorage.setItem(performanceChoiceKey,owner.userId);
  else localStorage.removeItem(performanceChoiceKey);
 }catch{}
 renderPerformanceChoice();
};
const incidentReporter=createDiagnosticReporter({storage:localStorage,context:diagnosticContext,send:async(ctx,payload,signal)=>{
 let request=ctx.client.rpc('lumen_record_diagnostics',payload);
 if(typeof request.abortSignal==='function')request=request.abortSignal(signal);
 const result=await request;if(result.error)throw Error('Diagnostics unavailable');return result.data;
}});
installDiagnosticListeners(window,incidentReporter);
function diagnosticChoice(){try{return JSON.parse(localStorage.getItem(diagnosticChoiceKey)||'null')}catch{return null}}
function saveDiagnosticChoice(owner,enabled,pending=false){try{localStorage.setItem(diagnosticChoiceKey,JSON.stringify({owner,enabled,pending}))}catch{}}
function renderDiagnosticPreference(message=''){
 if(typeof renderPerformanceChoice==='function')renderPerformanceChoice();
 const input=document.getElementById('diagnosticConsent'),status=document.getElementById('diagnosticConsentStatus');
 if(input){input.checked=diagnosticEnabled;input.disabled=!lumenUser||qaActive||diagnosticPending}
 if(status)status.textContent=message||t(!lumenUser?'account.diagnosticSignIn':diagnosticEnabled?'account.diagnosticOn':'account.diagnosticOff');
}
async function requestDiagnosticPreference(client,enabled){
 const controller=new AbortController();let timer;
 try{
  let request=client.rpc('lumen_diagnostic_preference',enabled===undefined?{}:{p_enabled:enabled});
  if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
  const result=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Preference timeout'))},5000)})]);
  if(result.error||typeof result.data?.enabled!=='boolean')throw Error('Preference unavailable');
  return result.data;
 }finally{clearTimeout(timer)}
}
// #999: Supabase emits SIGNED_IN on every focus/session check (about once a
// minute in production) and each event re-read the assistance status and the
// diagnostic preference: the top source of API logs. Re-read them on an
// account change, a forced refresh (reconnection) or at most every 15 minutes.
const DIAGNOSTIC_REFRESH_MS=15*60e3;let lastDiagnosticRefresh={owner:undefined,at:0};
function queueDiagnosticPreferenceRefresh(force=false){
 try{supportSession?.changed()}catch{}
 const owner=lumenUser?.id||null,now=Date.now();
 if(!force&&owner===lastDiagnosticRefresh.owner&&now-lastDiagnosticRefresh.at<DIAGNOSTIC_REFRESH_MS)return;
 lastDiagnosticRefresh={owner,at:now};
 try{setTimeout(()=>{void supportSession?.refresh()},0)}catch{}
 setTimeout(()=>{void refreshDiagnosticPreference(force)},0)
}
async function refreshDiagnosticPreference(force=false){
 try{
  const user=lumenUser?.id,client=lumenSupabase;
  if(!user||!client||qaActive){diagnosticEnabled=false;diagnosticOwner=null;diagnosticClient=null;incidentReporter.clear();renderDiagnosticPreference();return}
  if(diagnosticPending||(!force&&diagnosticOwner===user&&diagnosticClient===client))return;
  diagnosticOwner=user;diagnosticClient=client;diagnosticEnabled=false;
  const local=diagnosticChoice();
  if(local?.owner===user&&local.enabled&&!local.pending)diagnosticEnabled=true;
  incidentReporter.refresh();
  const pref=await requestDiagnosticPreference(client,local?.owner===user&&local.pending?false:undefined);
  if(lumenUser?.id!==user||lumenSupabase!==client)return;
  diagnosticEnabled=pref.enabled;saveDiagnosticChoice(user,pref.enabled);incidentReporter.refresh();renderDiagnosticPreference();
 }catch{renderDiagnosticPreference(t('account.diagnosticUnavailable'))}
}
async function changeDiagnosticPreference(){
 const input=document.getElementById('diagnosticConsent'),user=lumenUser?.id,client=lumenSupabase;
 if(!input||!user||!client||diagnosticPending)return;
 const enabled=input.checked;diagnosticPending=true;
 if(!enabled){diagnosticEnabled=false;incidentReporter.clear();saveDiagnosticChoice(user,false,true)}
 renderDiagnosticPreference(t('account.diagnosticSaving'));
 try{
  const pref=await requestDiagnosticPreference(client,enabled);
  if(lumenUser?.id!==user||lumenSupabase!==client)return;
  diagnosticEnabled=pref.enabled;saveDiagnosticChoice(user,pref.enabled);incidentReporter.clear();incidentReporter.refresh();
  renderDiagnosticPreference(t(pref.enabled?'account.diagnosticSharingOn':'account.diagnosticSharingOffErased'));
 }catch{renderDiagnosticPreference(t(enabled?'account.diagnosticActivationUnconfirmed':'account.diagnosticStopPending'))}
 finally{diagnosticPending=false;const checkbox=document.getElementById('diagnosticConsent');if(checkbox){checkbox.checked=diagnosticEnabled;checkbox.disabled=!lumenUser||qaActive}}
}
window.addEventListener('online',()=>queueDiagnosticPreferenceRefresh(true));
function recordGuidedDiagnostic(code,before,after){
 try{
  if(code==='guided_error'||!guidedDiagnosticTrace)guidedDiagnosticTrace=crypto.randomUUID();
  incidentReporter.capture(code,{stage:'guided',before,after,trace:guidedDiagnosticTrace});
  supportSession?.incident(code);
  if(code==='guided_input_released')guidedDiagnosticTrace=null;
 }catch{}
}
// #1266: one list for every call, so that the view of the pending wins is indexed once.
const navigationQuests=canonicalQuestList();
function navigationProgress(){return pendingNavigationProfile(lumenProgress,pendingNavigationEntries,lumenUser?.id,navigationQuests)}
// #962: bounded device storage health rides on each outbox observation (buckets and a
// quota/storage category only). A local write failure re-sends the last observation.
let localStorageError=null,lastOutboxObservation=null;
function outboxDeviceHealth(){const m=measureLocalStorage(localStorage);return {bytes:m.available?m.bytes:undefined,categories:m.categories,families:m.families,error:localStorageError}}
function reportOutboxHealth(observation){lastOutboxObservation=observation;return outboxHealthReporter.report({...observation,device:outboxDeviceHealth(),nativeVersion:LUMEN_NATIVE_VERSION})}
function noteLocalStorageError(kind){
 if(kind!=='quota'&&kind!=='storage')return;
 localStorageError=kind;
 if(lastOutboxObservation&&lastOutboxObservation.userId===lumenUser?.id&&lastOutboxObservation.client===lumenSupabase&&!qaActive)void reportOutboxHealth(lastOutboxObservation);
}
window.addEventListener('error',event=>{try{noteLocalStorageError(diagnosticErrorKind(event.error))}catch{}},true);
window.addEventListener('unhandledrejection',event=>{try{noteLocalStorageError(diagnosticErrorKind(event.reason))}catch{}});
const outboxHealthReporter=createOutboxHealthReporter({storage:localStorage,send:async(client,payload)=>{
 let result=await client.rpc('lumen_record_outbox_health',payload);
 // #1392: a server without the storage-detail overload keeps the observation without it.
 if(result.error?.code==='PGRST202'&&'p_storage_detail' in payload){const {p_storage_detail,...rest}=payload;payload=rest;result=await client.rpc('lumen_record_outbox_health',payload)}
 // #848: a server without the native-version overload keeps the 14-argument observation.
 if(result.error?.code==='PGRST202'&&'p_native_version' in payload){const {p_native_version,...rest}=payload;result=await client.rpc('lumen_record_outbox_health',rest)}
 if(result.error)throw Error('Observation unavailable');
}});
const syncPresentation=createSyncPresentation({onChange:view=>{
 renderSyncStatus(view);
 // Capture failure can make BOTH outbox stores unreadable. Report that risk
 // independently rather than rely on successful enumeration of pending work.
 if(view.status==='critical'&&lumenUser?.id&&!qaActive)void reportOutboxHealth({
  userId:lumenUser.id,client:lumenSupabase,version:document.getElementById('lumenAccountVersion')?.textContent||'unknown',
  state:'critical',pending:[],failures:view.failures
 });
}});
function renderSyncStatus(view,{announce=true}={}){
 let status=document.getElementById('cloudSyncStatus');
 if(!status){status=document.createElement('div');status.id='cloudSyncStatus';status.className='cloud-sync-status';(document.getElementById('authSessionControls')?.parentElement||document.body).append(status)}
 status.hidden=view.status==='confirmed';
 if(status.hidden){status.replaceChildren();delete status.dataset.message;return}
 status.setAttribute('role',view.alert?'alert':'status');
 const copy=view.status==='critical'?t('sync.unprotected'):view.status==='persistent'?t('sync.checkSave'):t('sync.pending');
 if(status.dataset.message===copy)return;status.dataset.message=copy;status.replaceChildren(document.createTextNode(copy));
 if(view.status==='critical'||view.status==='persistent'){
  const retry=document.createElement('button');retry.textContent=t('app.retry');retry.onclick=()=>retryAccountCloudSync();status.append(' ',retry);
  const exportButton=document.createElement('button');exportButton.textContent=t('sync.exportSave');exportButton.onclick=()=>exportLumenRecoveryBundle().catch(()=>{});status.append(' ',exportButton);
  status.append(' ',reportProblemButton('sync_'+view.status,'sync'));
 }
 if(announce&&view.alert&&view.status==='persistent')queueMicrotask(()=>syncPresentation.announced());
}
function presentPendingVictory(questId,operationId){
 const record=document.getElementById('successRecord');if(record)record.hidden=true;
 if(pendingVictoryView?.operationId===operationId)return;
 pendingVictoryView={questId,operationId,userId:lumenUser?.id,client:lumenSupabase,attemptId:attemptEngine.snapshot()?.attemptId,resetCount:attemptEngine.snapshot()?.resetCount||0};
 if(!pendingNavigationEntries.some(e=>e.operationId===operationId))pendingNavigationEntries.push({questId,operationId,userId:lumenUser?.id});
 const replay=questIsCompleted(lumenProgress,questId);
 syncPresentation.celebration(true);syncPresentation.pending({durable:true});
 pauseGameClock();board.classList.add('win');
 document.getElementById('successTitle').textContent=t('results.victory.pending');
 document.getElementById('successSub').textContent=t('results.victory.pendingCopy');
 document.getElementById('successTime').textContent=document.getElementById('time').textContent;
 document.getElementById('successRewards').innerHTML=replay?'<span class="success-reward"><span>'+t('results.victory.pendingPerformance')+'</span></span>':'<span class="success-reward"><span>✦</span><span>'+t('results.victory.pendingStar')+'</span></span>';
 document.getElementById('successRewards').hidden=false;
 for(const id of ['successAchievement','questResult']){const el=document.getElementById(id);if(el)el.hidden=true}
 // #682 (I): keep the five action/reward slots; a challenge waits for the server.
 const share=document.getElementById('successShare');if(share){share.hidden=false;share.disabled=true;share.title=t('results.victory.pendingShare')}
 // Never carry the previous victory's challenge explanation onto this pending one.
 const reason=document.getElementById('successChallengeReason');if(reason){reason.hidden=true;reason.textContent=''}
 document.getElementById('successNew').textContent=t('board.nextQuest');
 document.getElementById('successRetry').textContent=t('results.victory.retrySave');
 const quest=canonicalQuestList().find(q=>q.id===questId);
 let prior={};try{prior=quest?readQuestView(quest,lumenProgress,canonicalConstellationQuests(quest.constellationId),CONTENT_CONSTELLATIONS).badges||{}:{}}catch{}
 lastRewardState={stars:0,badges:{},qualifying:false,prior:{...prior},completed:replay,pending:true};
 const animationKey=lumenUser?.id+':'+operationId;
 if(!shownPendingVictories.has(animationKey)){shownPendingVictories.add(animationKey);if(!replay)launchWinStar(1,{pending:true})}
 // #682 (I) / #699: the pending victory uses the single result screen, never the
 // historical successOverlay card. Nothing is credited before the server ACK.
 if(quest)showSkyReveal(null,null,{quest,newlyCompleted:!replay,pending:true});
}
// True while the single result screen shows a local victory awaiting the server.
function pendingRevealOpen(questId){
 const o=document.getElementById('skyReveal');
 return !!o&&!o.hidden&&o.dataset.sync==='pending'&&(!questId||o.dataset.syncQuest===questId);
}
function renderPendingSyncStatus(){
 const slot=document.getElementById('skyRevealPodium');if(!slot)return;
 let box=document.getElementById('skyRevealSync');
 if(!box){box=document.createElement('div');box.id='skyRevealSync';box.className='victory-sync-status';box.setAttribute('role','status');slot.append(box)}
 const offline=typeof navigator!=='undefined'&&navigator.onLine===false;
 const text=document.createElement('p');
 text.textContent=t(offline?'victory.localPendingOffline':'victory.localPendingCloud');
 const retry=document.createElement('button');retry.type='button';retry.id='skyRevealSyncRetry';retry.textContent=t('victory.retrySave');
 // The durable outbox stays the only retry source; a tap never sends twice.
 retry.onclick=()=>{if(retry.disabled)return;retry.disabled=true;retry.textContent='Sauvegarde en cours…';
  Promise.resolve(retryPendingVictoryInPlace()).finally(()=>{if(retry.isConnected){retry.disabled=false;retry.textContent=t('victory.retrySave')}})};
 box.replaceChildren(text,retry);
}
let pendingVictoryRetryInFlight=null;
// #697: delay before a slow victory command shows its durable pending card.
const SLOW_VICTORY_PENDING_MS=2500;
function canRetryPresentedVictory(){
 const pending=pendingVictoryView,attempt=attemptEngine.snapshot();
 if(!pending||pending.userId!==lumenUser?.id||pending.client!==lumenSupabase||pending.attemptId!==attempt?.attemptId||(pending.resetCount??0)!==(attempt?.resetCount||0))return false;
 if(qaActive||authSessionPending||!cloudProfileReady||cloudProfileBusy||cloudProfileDirty||canonicalOutboxRetryInFlight||canonicalVictoryInFlight||legacyVictoryBusy||legacyCommandInFlight||document.visibilityState==='hidden'||navigator.onLine===false)return false;
 try{return sessionStorage.getItem('lumenPasswordRecoveryPending')!=='1'}catch{return false}
}
async function retryPresentedVictory({automatic=false}={}){
 const pending=pendingVictoryView;
 if(!pending||pending.userId!==lumenUser?.id||pending.client!==lumenSupabase||pending.attemptId!==attemptEngine.snapshot()?.attemptId)return;
 if(pendingVictoryRetryInFlight===pending||automatic&&!canRetryPresentedVictory())return false;
 // The original command is still running (slow network): keep its pending card.
 if(canonicalVictoryInFlight||legacyVictoryBusy)return false;
 pendingVictoryRetryInFlight=pending;
 try{
  if(automatic){
   const box=canonicalActiveQuest?canonicalVictoryOutbox:legacyVictoryOutbox;
   const state=await box.inspect(pending.userId);
   // Auth/review holds and changed sessions never authorize a foreground resend.
   if(pendingVictoryView!==pending||!canRetryPresentedVictory()||!state.retryable.some(entry=>entry.questId===pending.questId&&entry.operationId===pending.operationId))return false;
  }
  // Retry the frozen operation, without dismissing the victory presentation.
  pendingVictoryView=null;
  await celebrateSuccess();
  return !!pendingVictoryView&&canRetryPresentedVictory();
 }finally{if(pendingVictoryRetryInFlight===pending)pendingVictoryRetryInFlight=null}
}
// Manual retry of the presented pending victory, on the same screen: unpause its
// durable intent, then resend the same frozen operation. The confirmation then
// updates the screen in place. Only when the cloud session cannot retry here
// (not ready, dirty baseline, offline...) does it fall back to the full
// resynchronisation, which reloads the page as before.
async function retryPendingVictoryInPlace(){
 const pending=pendingVictoryView,ownerId=lumenUser?.id,client=lumenSupabase;
 if(!pending||!ownerId||pending.userId!==ownerId||pending.client!==client){syncPresentation.celebration(false);return retryAccountCloudSync()}
 // The original command or a retry is still running: never start a second commit.
 if(canonicalVictoryInFlight||legacyVictoryBusy||pendingVictoryRetryInFlight)return false;
 // Offline: keep the victory pending on screen; reconnection retries it automatically.
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return false;
 try{await (canonicalActiveQuest?canonicalVictoryOutbox:legacyVictoryOutbox).resume(ownerId,{kind:'all'})}
 catch{recordCloudDiagnostic('canonical_outbox_resume_pending',{reason:'storage'});return false}
 if(pendingVictoryView!==pending||lumenUser?.id!==ownerId||lumenSupabase!==client)return false;
 if(!canRetryPresentedVictory()){syncPresentation.celebration(false);return retryAccountCloudSync()}
 recordCloudDiagnostic('victory_pending_manual_retry',{reason:'in_place'});
 const stillPending=await retryPresentedVictory();
 if(pendingVictoryView||lumenUser?.id!==ownerId||lumenSupabase!==client)return stillPending;
 // Other victories still queued (rare): keep the previous full resynchronisation,
 // which replays every durable intent. A single victory is confirmed in place.
 let remaining=0;
 try{remaining=(await canonicalVictoryOutbox.pending(ownerId)).length+(await legacyVictoryOutbox.pending(ownerId)).length}catch{remaining=1}
 if(remaining&&lumenUser?.id===ownerId&&lumenSupabase===client)return retryAccountCloudSync();
 return stillPending;
}
function leavePendingVictoryForNavigation(){
 if(!pendingVictoryView)return;
 const pending=pendingVictoryView;
 if(pending.userId===lumenUser?.id&&pending.client===lumenSupabase&&pending.attemptId===attemptEngine.snapshot()?.attemptId)attemptEngine.complete();
 // The immutable outbox entry remains the sole retry source. Retire only the
 // solved board's presentation before preparing a different acquired replay.
 pendingVictoryView=null;syncPresentation.celebration(false);hideSuccess();
 if(pendingRevealOpen())closeUnifiedSkyReveal();
}
// Session-scoped permission to replay ledger commands after verified hydration
// found only a local legacy divergence. Never a second profile or reward cache.
let canonicalRecoveryContext=null;
function gameplaySyncState(){
 let recovering=true;try{recovering=sessionStorage.getItem('lumenPasswordRecoveryPending')==='1'}catch{}
 return gameplayDomainState({signedIn:!!lumenUser,ready:qaActive||cloudProfileReady,
  blocked:authSessionPending||recovering||!!lumenUser&&!lumenSupabase,
  userId:lumenUser?.id,client:lumenSupabase,generation:cloudHydrationGeneration,
  failure:cloudProfileFailure,proof:canonicalRecoveryContext});
}
function confirmedReplayAllowed(quest){return !qaActive&&gameplaySyncState().confirmedReplayIds.includes(quest?.id)}

// Local-only, privacy-safe cloud diagnostics. Never log IDs, emails, tokens or save payloads.
const cloudDiagKey="lumenCloudDiagnosticsV1";
function recordCloudDiagnostic(event,details={}){
 if(event==='local_preservation_failed')try{noteLocalStorageError('storage')}catch{}
 try{if(event==='local_preservation_failed')guestJourney.error('storage');else if(event==='guest_victory_pending')guestJourney.error('sync')}catch{}
 try{autoIncidentReporter?.observe(event)}catch{}
 try{const detail=mapCloudDiagnostic(event,details);if(detail){incidentReporter.capture(detail.code,detail);supportSession?.incident(detail.code)}}catch{}
 try{
  const previous=JSON.parse(localStorage.getItem(cloudDiagKey)||"[]");
  const entry={at:new Date().toISOString(),event,...details};
  localStorage.setItem(cloudDiagKey,JSON.stringify([...previous.slice(-39),entry]));
  console.info("[Lumen cloud diagnostic]",entry);
 }catch(_){}
 // Local quota/corruption and diagnostic failures must not suppress the server
 // incident signal: this is exactly when remote observability is needed.
 try{recordCloudHealth(event,details)}catch(_){}
 try{
  // Best-effort, bounded telemetry: never transmit account IDs, profile
  // contents, diagnostic details, or tokens. The server derives identity from JWT.
  const achievementBlocked=event==="cloud_achievements_recovery_blocked";
  if((["hydration_failed","hydration_ready","hydration_reconciliation"].includes(event)||achievementBlocked)&&
     lumenSupabase&&lumenUser&&!qaActive){
   // #711: a failed hydration reports its fine detail (fixed vocabulary) and its
   // stage (fixed list); the server maps anything else to "unknown".
   const failed=event==="hydration_failed";
   const reason=failed&&typeof details.detail==="string"&&details.detail!=="unknown"?details.detail.slice(0,64):typeof details.reason==="string"?details.reason.slice(0,64):null;
   const outcome=achievementBlocked?"blocked":failed&&typeof details.stage==="string"?details.stage.slice(0,48):typeof details.result==="string"?details.result.slice(0,32):null;
   Promise.resolve(lumenSupabase.rpc("lumen_record_sync_health",{
    p_event:achievementBlocked?"hydration_reconciliation":event,p_reason:reason,p_outcome:outcome,
    p_version:String(document.getElementById("lumenAccountVersion")?.textContent||"unknown").slice(0,80)
   })).catch(()=>{});
  }
 }catch(_){}
}
// Health counters are deliberately aggregate-only: no player identifiers or profile data.
const cloudHealthKey="lumenCloudHealthV1";
function cloudHealthSnapshot(){
 try{return JSON.parse(localStorage.getItem(cloudHealthKey)||"{}")}catch{return {}}
}
function recordCloudHealth(event,details={}){
 try{
  const state=cloudHealthSnapshot();
  const now=Date.now();
  const next={...state,updatedAt:new Date(now).toISOString(),lastEvent:event,
   failures:Number(state.failures||0)+(event==="hydration_failed"?1:0),
   blocked:Number(state.blocked||0)+(event==="hydration_reconciliation"&&details.result==="blocked"?1:0)};
  if(event==="hydration_ready"){next.lastReadyAt=new Date(now).toISOString();next.blockedSince=null;next.failuresSinceReady=0}
  if(event==="hydration_failed"||(event==="hydration_reconciliation"&&details.result==="blocked")){
   next.blockedSince=state.blockedSince||new Date(now).toISOString();
   next.failuresSinceReady=Number(state.failuresSinceReady||0)+1;
  }
  next.stalled=!!next.blockedSince&&now-Date.parse(next.blockedSince)>15*60*1000;
  localStorage.setItem(cloudHealthKey,JSON.stringify(next));
 }catch(_){}
}
function cloudDiagnosticReport(){
 try{return JSON.stringify({app:"Lumen",version:document.getElementById("lumenAccountVersion")?.textContent||"unknown",...(LUMEN_NATIVE_VERSION?{android:LUMEN_NATIVE_VERSION,androidUpdate:readNativeUpdate(sessionStorage)}:{}),events:JSON.parse(localStorage.getItem(cloudDiagKey)||"[]")},null,2)}
 catch(_){return "Diagnostics indisponibles"}
}
function showAccountCloudDiagnostic(){
 try{renderDiagnosticPreference();queueDiagnosticPreferenceRefresh(true)}catch{}
 syncMobileAuthUI();
 const panel=document.getElementById("accountSyncDiagnosticPanel"),text=document.getElementById("accountSyncDiagnosticText"),copy=document.getElementById("copyAccountSyncDiagnostic");
 if(!panel||!text)return;
 text.value=cloudDiagnosticReport();panel.hidden=false;
 const section=document.getElementById('mySpaceData');if(section)section.open=true;
 if(copy)copy.textContent=t('account.copyDiagnostic');
 void refreshAccountStorage();
}
let storageRefreshVersion=0;
function storageSize(bytes){
 const power=bytes>=1024**3?3:bytes>=1024**2?2:1;
 return (bytes/1024**power).toLocaleString('fr-FR',{maximumFractionDigits:1})+' '+['','Kio','Mio','Gio'][power];
}
async function refreshAccountStorage(){
 const version=++storageRefreshVersion;
 const report=await storageReport(localStorage);
 if(version!==storageRefreshVersion)return;
 const summary=document.getElementById('accountStorageSummary');
 if(summary){
  const labels={progress:'Progression et partie',backups:'Copies de sauvegarde',pending:'Opérations en attente',logs:'Journaux',auth:'Connexion',settings:'Préférences',other:'Autres données du site'};
  summary.textContent=report.local.available?
   'Espace local de LUMEN : '+storageSize(report.local.bytes)+' estimés\n'+Object.entries(report.local.categories).filter(([,group])=>group.entries>0).map(([name,group])=>labels[name]+' : '+storageSize(group.bytes)).join('\n'):'Espace local de LUMEN : mesure indisponible.';
  if(report.indexed?.available)summary.textContent+='\n'+Object.entries(report.indexed.categories).map(([name,group])=>({archives:'Archives protégées',checkpoints:'Points de reprise',pending:'File protégée'})[name]+' : '+storageSize(group.bytes)).join('\n');
  if(report.browser.available)summary.textContent+='\nDonnées du site (estimation navigateur) : '+storageSize(report.browser.usage)+'. Le budget navigateur de '+storageSize(report.browser.quota)+' est distinct du plafond de localStorage.';
  summary.textContent+='\nCes mesures ne permettent pas de connaître l’espace libre du téléphone.';
 }
 const text=document.getElementById('accountSyncDiagnosticText');
 if(text){try{const diagnostic=JSON.parse(cloudDiagnosticReport());text.value=JSON.stringify({...diagnostic,storage:report},null,2)}catch{}}
}
async function compactAccountStorage(){
 const button=document.getElementById('archiveAccountStorage'),status=document.getElementById('accountStorageStatus');
 if(!button||button.disabled)return;
 button.disabled=true;if(status)status.textContent='Archivage des anciennes copies…';
 const user=lumenUser,client=lumenSupabase;
 try{
  const result=await archiveRecoveryBackups(localStorage,{sessionValid:()=>lumenUser===user&&lumenSupabase===client});
  if(status)status.textContent=result.interrupted?'Archivage interrompu : les données locales ont changé.':result.failed?'Archivage incomplet : les copies non vérifiées restent en place.':result.archived?storageSize(result.bytes)+' libérés · '+result.archived+' copies archivées et exportables.':'Aucune ancienne copie à archiver.';
  await refreshAccountStorage();
 }finally{button.disabled=false}
}
async function copyAccountCloudDiagnostic(){
 showAccountCloudDiagnostic();
 await refreshAccountStorage();
 const text=document.getElementById("accountSyncDiagnosticText"),copy=document.getElementById("copyAccountSyncDiagnostic");
 if(!text)return;
 try{await navigator.clipboard.writeText(text.value);if(copy)copy.textContent="Diagnostic copié ✓"}
 catch(_){text.focus();text.select();if(copy)copy.textContent="Sélectionner puis copier"}
}
// Explicit player-controlled export: never uploads or mutates any backup.
async function exportLumenRecoveryBundle(){
 const prefixList=["lumenProgressV1","lumenCloudOwnerId","lumenActiveAttemptV1","lumenCanonicalVictoryOutbox","lumenLegacyVictoryOutbox","lumenWalletVictoryOutbox","lumenGuestClaimV1:","lumenLocalQuarantineV1:","lumenUnsyncedCloudBackupV1:","lumenUnsyncedCloudBackupV2:","lumenBeforeCloud","lumenBeforeWalletRecovery","lumenBeforeAccountSwitch_","lumenBeforeCanonicalStartMetadata","lumenGuestBeforeAccount_"];
 const local={};
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);
  if(prefixList.some(prefix=>key.startsWith(prefix))||/^lumen(?:Canonical|Legacy)RecreatedCaptureArchiveV1:/.test(key))local[key]=localStorage.getItem(key);
 }
 const indexed={},cloudRecoveryIndexedDB={};
 if(typeof indexedDB!=="undefined"){
  for(const [databaseName,output] of [["lumen-unsynced-checkpoints",indexed],["lumenCloudRecoveryV1",cloudRecoveryIndexedDB]]){
  await new Promise((resolve,reject)=>{
   const request=indexedDB.open(databaseName,1);
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("snapshots"))db.createObjectStore("snapshots")};
   request.onerror=()=>reject(request.error||Error("IndexedDB unavailable"));
   request.onsuccess=()=>{
    const db=request.result;
    const tx=db.transaction("snapshots","readonly");
    const store=tx.objectStore("snapshots");
    const cursor=store.openCursor();
    cursor.onsuccess=()=>{const item=cursor.result;if(item){output[item.key]=item.value;item.continue()}};
    cursor.onerror=()=>{db.close();reject(cursor.error||Error("IndexedDB read failed"))};
    tx.oncomplete=()=>{db.close();resolve()};
    tx.onerror=()=>{db.close();reject(tx.error||Error("IndexedDB transaction failed"))};
    tx.onabort=()=>{db.close();reject(tx.error||Error("IndexedDB transaction aborted"))};
   };
  });
  }
 }
 const commandIndexedDB=typeof indexedDB==='undefined'?{}:await exportCommandStorage();
 const bundle={app:"Lumen",format:"recovery-export-v1",exportedAt:new Date().toISOString(),localStorage:local,indexedDB:indexed,cloudRecoveryIndexedDB,commandIndexedDB};
 const url=URL.createObjectURL(new Blob([JSON.stringify(bundle,null,2)],{type:"application/json"}));
 try{
  const a=document.createElement("a");a.href=url;a.download="lumen-sauvegarde-"+new Date().toISOString().slice(0,10)+".json";
  document.body.append(a);a.click();a.remove();
 }finally{setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
async function flushCloudProfile(){
 if(legacyCommandInFlight){cloudProfileDirty=true;return false}
 if(cloudProfileBusy){
  cloudProfileDirty=true;
  await cloudProfileInFlight;
  return flushCloudProfile();
 }
 if(!cloudProfileReady||!lumenUser||!lumenSupabase||qaActive){
  recordCloudDiagnostic("flush_blocked",{profileReady:cloudProfileReady,signedIn:!!lumenUser,clientReady:!!lumenSupabase,qa:qaActive,sessionPending:authSessionPending});
  if(lumenUser&&!qaActive)preserveUnsyncedCloudProgress("cloud-not-ready");return false
 }
 cloudProfileBusy=true;
 const savingUserId=lumenUser.id;
 const savingCloudClient=lumenSupabase;
 const sameSavingSession=()=>lumenUser?.id===savingUserId&&lumenSupabase===savingCloudClient&&!authSessionPending&&!qaActive&&cloudProfileReady;
 const current=JSON.parse(JSON.stringify(lumenProgress));
 cloudProfileInFlight=(async()=>{
  try{
   const savedBaseline=await compareAndSwapCloudProfile(savingCloudClient,current,cloudProfileBaseline,{userId:savingUserId});
   if(!sameSavingSession())return false;
   cloudProfileBaseline=savedBaseline;
   // Verify the secondary legacy progress table as well as the full profile.
   // Failure must remain observable, not masquerade as successful sync.
   const mirror=await verifyLegacyProgressMirror();
   if(!sameSavingSession())return false;
   if(!mirror.ok){
    cloudProfileFailure={reason:"legacy_mirror",detail:mirror.reason};
    recordCloudDiagnostic("legacy_mirror_failed",{kind:mirror.reason,pending:Number(mirror.pending||0)});
    preserveUnsyncedCloudProgress("legacy-mirror-failed");
    return false;
   }
   cloudProfileFailure=null;
   recordCloudDiagnostic("flush_success",{profileReady:cloudProfileReady,legacyMirrorVerified:true});
   return true;
  }catch(e){
   if(!sameSavingSession())return false;
   cloudProfileFailure={reason:"network"};
   recordCloudDiagnostic("flush_failed",{kind:"write",errorCode:String(e?.code||e?.status||"unknown").slice(0,48),profileReady:cloudProfileReady});
   preserveUnsyncedCloudProgress("save-failed");
   try{
    const remote=await confirmVerifiedProfile(savingCloudClient,{userId:savingUserId,candidates:[current,cloudProfileBaseline]});
    if(!sameSavingSession())return false;
    if(remote && sameCloudProfile(remote,current)){
     // A matching snapshot does not prove that the secondary progress mirror
     // was saved. Apply the same verification as the normal successful path.
     cloudProfileBaseline=remote;
     const mirror=await verifyLegacyProgressMirror();
     if(!sameSavingSession())return false;
     if(!mirror.ok){
      cloudProfileFailure={reason:"legacy_mirror",detail:mirror.reason};
      recordCloudDiagnostic("legacy_mirror_failed",{kind:mirror.reason,pending:Number(mirror.pending||0)});
      preserveUnsyncedCloudProgress("legacy-mirror-failed");
      return false;
     }
     cloudProfileFailure=null;
     recordCloudDiagnostic("flush_success",{profileReady:cloudProfileReady,legacyMirrorVerified:true,recoveredAfterError:true});
     return true;
    }
    if(remote && cloudProfileBaseline && !sameCloudProfile(remote,cloudProfileBaseline)){cloudProfileFailure={reason:"conflict"};recordCloudDiagnostic("flush_conflict",{kind:"version"});preserveUnsyncedCloudProgress("version-conflict")}
   }catch(readError){console.warn("Lumen cloud verification unavailable",readError)}
   console.warn("Lumen cloud save not confirmed; progress must not advance",e);
   return false;
  }finally{
   cloudProfileBusy=false;
   if(cloudProfileDirty){cloudProfileDirty=false;scheduleCloudProfile()}
   // #1010: the replay scheduler stops when it is woken while a save is busy or
   // dirty (nearly always during play), leaving a pending victory until reload.
   // A settled save is the moment it can run again.
   else try{if(outboxRetryWanted)canonicalRecovery.schedule()}catch{}
   try{syncMobileAuthUI()}catch{}
  }
 })();
 return cloudProfileInFlight;
}
// Secondary durable store when localStorage quota is exhausted. Never deletes older snapshots.
function preserveUnsyncedInIndexedDB(uid,payload){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"){reject(Error("IndexedDB unavailable"));return}
  const request=indexedDB.open("lumen-unsynced-checkpoints",1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("snapshots"))db.createObjectStore("snapshots")};
  request.onerror=()=>reject(request.error||Error("IndexedDB open failed"));
  request.onsuccess=()=>{
   const db=request.result;
   const key=uid+":"+Date.now()+":"+Math.random().toString(36).slice(2);
   let tx;
   try{tx=db.transaction("snapshots","readwrite");tx.objectStore("snapshots").put(payload,key)}
   catch(error){db.close();reject(error);return}
   tx.onerror=()=>{db.close();reject(tx.error||Error("IndexedDB write failed"))};
   tx.onabort=()=>{db.close();reject(tx.error||Error("IndexedDB write aborted"))};
   tx.oncomplete=()=>{
    // Verify the committed record in a separate transaction.
    try{
     const read=db.transaction("snapshots","readonly").objectStore("snapshots").get(key);
     read.onsuccess=()=>{db.close();read.result===payload?resolve(true):reject(Error("IndexedDB verification failed"))};
     read.onerror=()=>{db.close();reject(read.error||Error("IndexedDB verification failed"))};
    }catch(error){db.close();reject(error)}
   };
  };
 })
}
// Preserve unsynced changes independently of the normal cloud authority slot.
// The backup is intentionally never consumed automatically; recovery needs a review.
function preserveUnsyncedCloudProgress(reason){
 // Immutable checkpoints: a previous unsynced victory must not be overwritten
 // just because a later snapshot has the same (or smaller) solved count.
 try{
  const uid=lumenUser?.id;
  if(!uid||qaActive)return false;
  const prefix="lumenUnsyncedCloudBackupV2:"+uid+":";
  const progress=JSON.parse(JSON.stringify(lumenProgress));
  const payload=JSON.stringify({savedAt:new Date().toISOString(),reason,progress});
  const latestKey=prefix+"latest";
  const latest=localStorage.getItem(latestKey);
  if(latest){
   try{
    const prev=JSON.parse(latest);
    if(sameCloudProfile(prev.progress,progress))return true;
   }catch(_){}
  }
  const key=prefix+Date.now()+":"+Math.random().toString(36).slice(2);
  // Write immutable checkpoint first, then update the convenient latest pointer.
  localStorage.setItem(key,payload);
  if(localStorage.getItem(key)!==payload)throw Error("Unsynced checkpoint not verified");
  try{localStorage.setItem(latestKey,payload)}catch(_){}
  recordCloudDiagnostic("outbox_preserved",{verified:true});
  return true;
 }catch(error){
  // Fallback to legacy slot; NEVER prune immutable checkpoints to save space.
  try{
   const key="lumenUnsyncedCloudBackupV1:"+lumenUser?.id;
   if(!localStorage.getItem(key)){
    const value=JSON.stringify({savedAt:new Date().toISOString(),reason,progress:lumenProgress});
    localStorage.setItem(key,value);
    return localStorage.getItem(key)===value;
   }
  }catch(_){}
  // localStorage may be full; keep an independent durable copy in IndexedDB.
  if(error?.name==="QuotaExceededError"&&lumenUser?.id){
   const payload=JSON.stringify({savedAt:new Date().toISOString(),reason,progress:lumenProgress});
   preserveUnsyncedInIndexedDB(lumenUser.id,payload)
    .then(()=>recordCloudDiagnostic("outbox_preserved",{verified:true,store:"indexeddb"}))
    .catch(()=>recordCloudDiagnostic("outbox_preservation_failed",{kind:"quota",store:"indexeddb"}));
   return false; // Async fallback: do not claim success before verification.
  }
  recordCloudDiagnostic("outbox_preservation_failed",{kind:error?.name==="QuotaExceededError"?"quota":"other"});
  console.warn("LUMEN unsynced backup could not be verified",error);
  return false;
 }
}
async function confirmCloudReward({durable=false}={}){
 recordCloudDiagnostic("victory_preflight",{profileReady:cloudProfileReady,signedIn:!!lumenUser,clientReady:!!lumenSupabase,qa:qaActive,sessionPending:authSessionPending});
 if(qaActive||!lumenUser)return true;
 if(cloudProfileTimer!==null){clearTimeout(cloudProfileTimer);cloudProfileTimer=null}
 if(await flushCloudProfile())return true;
 const protectedLocal=durable||preserveUnsyncedCloudProgress('victory-pending')===true;
 syncPresentation.failed({durable:protectedLocal,retryable:cloudProfileFailure?.reason!=='conflict'});
 // Historical diagnostic name retained; the warning is now non-modal.
 if(!protectedLocal)recordCloudDiagnostic('victory_dialog',{nonBlocking:true,reason:'capture_unconfirmed'});
 return false;
}

function scheduleCloudProfile(){
 if(legacyCommandInFlight){cloudProfileDirty=true;return}
 if(!cloudProfileReady||!lumenUser||qaActive)return;
 if(cloudProfileTimer!==null)clearTimeout(cloudProfileTimer);
 cloudProfileTimer=setTimeout(()=>{cloudProfileTimer=null;flushCloudProfile()},1800);
}
// Reconnect only retries a previously failed write. Never replay arbitrary
// unsynced checkpoints: those require reconciliation against verified cloud.
// A victory saved while offline must be retried even when the full profile
// had no pending dirty snapshot. Only the signed-in session may replay it.
let canonicalOutboxRetryInFlight=false;
function canReplayCanonicalOutbox(){
 if(legacyVictoryBusy)return false;
 if(qaActive||!lumenUser||!lumenSupabase||authSessionPending||cloudProfileBusy||canonicalActiveQuest||document.visibilityState==="hidden"||navigator.onLine===false)return false;
 try{if(sessionStorage.getItem("lumenPasswordRecoveryPending")==="1")return false}catch{return false}
 if(cloudProfileReady)return !cloudProfileDirty;
 return cloudProfileFailure?.reason==="partial_reconciliation"&&canonicalRecoveryContext?.userId===lumenUser.id&&canonicalRecoveryContext?.client===lumenSupabase;
}
async function recoverQueuedCanonicalReceipt(ownerId,client,entry,sessionValid){
 if(!sessionValid()||entry.userId!==ownerId||!entry.operationId)return null;
 const quest=canonicalQuestList().find(q=>q.id===entry.questId&&q.legacyIndex===null);
 if(!quest)return null;
 const committed=await loadCommittedCanonicalAttempt(client,quest,entry.operationId,{userId:ownerId,sessionValid});
 if(!sessionValid()||!committed)return null;
 await canonicalVictoryOutbox.archiveRecreatedCapture(ownerId,entry,committed,{sessionValid});
 if(!sessionValid())return null;
 recordCloudDiagnostic('canonical_queued_receipt_recovered',{count:1});
 return committed;
}
async function recoverQueuedLegacyReceipt(ownerId,client,entry,sessionValid){
 if(!sessionValid()||entry.userId!==ownerId||!entry.operationId)return null;
 const committed=await loadCommittedLegacyAttempt(client,entry.questId,entry.operationId,{userId:ownerId,sessionValid});
 if(!sessionValid()||!committed)return null;
 await legacyVictoryOutbox.archiveRecreatedCapture(ownerId,entry,committed,{sessionValid});
 if(!sessionValid())return null;
 rememberLegacyAck(localStorage,ownerId,committed.receipt);
 recordCloudDiagnostic('legacy_queued_receipt_recovered',{count:1});
 return committed;
}
async function retryPendingCanonicalOutboxOnReconnect(){
 if(canonicalOutboxRetryInFlight||!canReplayCanonicalOutbox())return;
 const userId=lumenUser.id,client=lumenSupabase;
 const sessionValid=()=>lumenUser?.id===userId&&lumenSupabase===client&&canReplayCanonicalOutbox();
 // Acquire before the first async read: online/resume can race the timer.
 canonicalOutboxRetryInFlight=true;
 try{
  let remaining;
  try{remaining=await canonicalVictoryOutbox.pending(userId)}catch(error){recordCloudDiagnostic("canonical_outbox_read_failed",{reason:"integrity"});return}
  if(!sessionValid())return;
  if(!remaining.length)return;
  recordCloudDiagnostic('canonical_outbox_retry_started',{reason:'retry'});
  const confirmed=await replayCanonicalVictoryOutbox(canonicalVictoryOutbox,userId,
   (questId,reward,options)=>commitCanonicalVictory(client,questId,reward,options),{sessionValid,recoverCommitted:entry=>recoverQueuedCanonicalReceipt(userId,client,entry,sessionValid),
    onIssue:({kind,stage,errorCode})=>recordCloudDiagnostic("canonical_outbox_recovery_pending",{reason:kind,stage,errorCode})});
  if(!sessionValid())return;
  if(confirmed.length){
   recordCloudDiagnostic("canonical_outbox_reconnect_replayed",{count:confirmed.length});
   // Do not overwrite in-memory local progress that could include an unsynced
   // play. Re-run the normal non-destructive hydration on next navigation.
   if(cloudProfileReady&&!cloudProfileDirty&&!cloudProfileBusy&&!canonicalActiveQuest)location.reload();
   else recordCloudDiagnostic("canonical_outbox_isolated_recovered",{count:confirmed.length,fullSync:false});
  }
 }catch(error){recordCloudDiagnostic("canonical_outbox_reconnect_failed",{reason:"retry"})}
 finally{canonicalOutboxRetryInFlight=false}
}
function retryPendingCloudWriteOnReconnect(){
 if(pendingVictoryView&&navigator.onLine!==false)void retryPresentedVictory({automatic:true});
 if(qaActive||!lumenUser||!lumenSupabase)return;
 void retryPendingCanonicalOutboxOnReconnect();
 canonicalRecovery.schedule();
 if(!cloudProfileReady){acquisitionRecoveryAttempts=0;void acquisitionRecovery.wake();return;}
 if(!["network","legacy_mirror"].includes(cloudProfileFailure?.reason))return;
 if(cloudProfileBusy||cloudProfileTimer!==null)return;
 recordCloudDiagnostic("flush_retry_online",{reason:cloudProfileFailure.reason});
 scheduleCloudProfile();
}
window.addEventListener("online",retryPendingCloudWriteOnReconnect);
// Returning to an installed PWA does not necessarily dispatch an online event.
// Retry only the same recoverable errors, once the document is visible and
// the browser reports connectivity. Never attempt a divergent snapshot.
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible"&&navigator.onLine!==false){
  retryPendingCloudWriteOnReconnect();
 }else canonicalRecovery.cancel();
});
function reportLocalPersistence(result){
 const status=document.getElementById('localPersistenceStatus');
 if(status){status.hidden=!!result.ok;status.textContent=result.ok?'':result.code==='LOCAL_INVALID_DATA'||result.code==='LOCAL_UNSUPPORTED_PROFILE'
  ?'La sauvegarde locale ne peut pas être chargée. Les données sont conservées ; exporte tes sauvegardes avant de poursuivre.'
  :'La sauvegarde sur cet appareil n’est pas confirmée. Garde Lumen ouvert et réessaie ; tes copies précédentes sont conservées.';}
 if(!result.ok)recordCloudDiagnostic('local_preservation_failed',{reason:result.code});
}
const {loadLumenProgress,saveLumenProgress}=createLocalPersistence(localStorage,()=>lumenProgress,{progressKey:qaActive?"lumenQaProgressV1":"lumenProgressV1",onSave:result=>{reportLocalPersistence(result);scheduleCloudProfile();if(refreshAdventureOffer)queueMicrotask(()=>refreshAdventureOffer?.('mastery'))},onIssue:reportLocalPersistence});
let dailyPushSettings,reminderInvite=null;
// #1035: optional push for a challenge received from a friend; apart from the reminder.
let socialPushSettings,notificationSettings,markChallengeInboxSeen=()=>{};
const persistenceModel={
get lumenSupabase(){return lumenSupabase},set lumenSupabase(value){if(lumenSupabase!==value){cloudHydrationGeneration++;canonicalRecoveryContext=null;canonicalRecovery.cancel()}lumenSupabase=value},
get lumenEntitlements(){return lumenEntitlements},set lumenEntitlements(value){lumenEntitlements=Array.isArray(value)?value:[]},
get lumenEntitlementsState(){return lumenEntitlementsState},set lumenEntitlementsState(value){lumenEntitlementsState=value;if(refreshAdventureOffer)queueMicrotask(()=>refreshAdventureOffer?.('mastery'))},
get lumenCapabilities(){return lumenCapabilities},set lumenCapabilities(value){lumenCapabilities=Array.isArray(value)?value:[]},
get lumenUser(){return lumenUser},set lumenUser(value){if(lumenUser?.id!==value?.id){badgeJourney=null;cloudHydrationGeneration++;canonicalRecovery.cancel();canonicalRecoveryContext=null;canonicalOutboxNotice=null;verifiedOfflineOwnerId=null;if(value===null)clearVerifiedOfflineOwner(localStorage);cloudProfileReady=false;cloudProfileBaseline=null;cloudProfileFailure=null;lumenNickname="";lumenEntitlements=[];lumenEntitlementsState=value?'loading':'idle';if(refreshAdventureOffer)queueMicrotask(()=>refreshAdventureOffer?.('mastery'))}lumenUser=value},
get lumenCloudReady(){return lumenCloudReady},set lumenCloudReady(value){lumenCloudReady=value},
get lumenNickname(){return lumenNickname},set lumenNickname(value){lumenNickname=value},
get lumenProgress(){return lumenProgress},set lumenProgress(value){lumenProgress=value},
get sequentialSolvedCount(){return sequentialSolvedCount},set sequentialSolvedCount(value){sequentialSolvedCount=value},
get levelIndex(){return levelIndex},set levelIndex(value){levelIndex=value},
get navigationLocked(){return !!socialChallenge},
get usedHintThisGame(){return usedHintThisGame},set usedHintThisGame(value){usedHintThisGame=value}
};
const {loadLumenProfile,saveLumenNickname,loadEntitlements,loadInternalCapabilities,cloudSavePuzzle,verifyLegacyProgressMirror,cloudMergeProgress,initLumenCloud,cloudSaveDaily,cloudMergeDaily,cloudMergeHistoricalPerformance,signIn,signInWithGoogleToken,emailPasswordAuth,setAccountPassword,requestPasswordRecovery,signOut,hydrateCloudProfile}=createCloudPersistence(persistenceModel,{activeGameSeconds:(...args)=>activeGameSeconds(...args),campaignQuestCount:()=>playableQuestCount(),exactSkyScoreForSolvedPrefix:(...args)=>exactSkyScoreForSolvedPrefix(...args),saveLumenProgress:(...args)=>saveLumenProgress(...args),refreshJourney:(...args)=>refreshJourney(...args),init:(...args)=>init(...args),getLocale:()=>localePreference?.locale??"fr",isLocaleWriteAck:user=>localeWrite?.owner===user.id&&user.user_metadata?.[ACCOUNT_LOCALE_FIELD]?.at===localeWrite.choice.at&&user.user_metadata?.[ACCOUNT_LOCALE_FIELD]?.mode===localeWrite.choice.mode,onAccountChanged:(event)=>{if(event?.type==="account"||event?.type==="password_recovery")updateLocaleAccount(event.authEvent);queueMicrotask(()=>rankingView.mount());if(event?.type==="account")queueMicrotask(()=>{void refreshCommerce();void dailyRecaps?.wake();void refreshDailyEntry();const signedOut=event.authEvent==='SIGNED_OUT';dailyPushSettings?.ownerChanged({signedOut});socialPushSettings?.ownerChanged({signedOut})});queueDiagnosticPreferenceRefresh();if(event?.authEvent)recordCloudDiagnostic("auth_state_changed",{authEvent:event.authEvent,signedIn:!!lumenUser});if(["SIGNED_IN","TOKEN_REFRESHED"].includes(event?.authEvent)){const ownerId=lumenUser?.id,client=lumenSupabase;setTimeout(()=>{void resumeCanonicalAfterAuthRefresh(ownerId,client);void resumeLegacyAfterAuthRefresh(ownerId,client);acquisitionRecoveryAttempts=0;void acquisitionRecovery.wake()},0)}if(event?.type==="restore_failed"){cloudProfileFailure={reason:"restore_failed"};if(event.network)queueMicrotask(()=>enterNetworkUnavailable('auth'))}if(event?.type==="profile"){queueMicrotask(()=>void refreshRankingAccount());const input=document.getElementById("nicknameInput");if(input)input.value=lumenNickname}if(event?.type==="password_recovery")sessionStorage.setItem("lumenPasswordRecoveryPending","1");updateAuthUI();if(event?.type==="auth_link")showAuthLinkResult(event.result);if(event?.type==="account"&&lumenUser)void refreshCanonicalOutboxNotice(lumenUser.id);if(event?.type==="account"||event?.type==="profile")setTimeout(()=>void retryGuestClaims(),0);if(event?.type==="account"&&navigator.onLine===false&&offlineQuestAccessContext().verifiedSession)void resumeOfflineAfterAuth(lumenUser?.id,lumenSupabase);if(event?.type==="password_recovery")openPasswordRecovery()},renderDaily:(...args)=>renderDaily(...args),claimWalletDaily:(date,index)=>claimWalletDaily(date,index),afterAuthCloudSync:async()=>{
 if(qaActive||!lumenUser||!lumenSupabase)return;
 const priorAcquisitionRecovery=canonicalRecoveryContext;
 canonicalRecoveryContext=null;canonicalRecovery.cancel();
 if(sessionStorage.getItem("lumenPasswordRecoveryPending")==="1")return;
 const accountId=lumenUser.id,hydrationClient=lumenSupabase;
 const acquisitionRetryContinuation=priorAcquisitionRecovery?.retryAcquisitions===true&&
  priorAcquisitionRecovery.userId===accountId&&priorAcquisitionRecovery.client===hydrationClient&&
  priorAcquisitionRecovery.generation===cloudHydrationGeneration;
 const hydrationGeneration=++cloudHydrationGeneration;
 const sessionValid=()=>lumenUser?.id===accountId&&lumenSupabase===hydrationClient&&!qaActive&&cloudHydrationGeneration===hydrationGeneration;
 cloudProfileReady=false;cloudProfileBaseline=null;
 let hydrationStage="start",guestRecovered=false;
 try{
  hydrationStage="local_read";
  const original=localStorage.getItem("lumenProgressV1");
  const incoming=original?JSON.parse(original):lumenProgress;
  // First login: create the profile exactly once. An existing cloud profile wins.
  const ownerKey='lumenCloudOwnerId';
  const currentOwner=localStorage.getItem(ownerKey);
  if(!currentOwner)preserveGuestBeforeHydration(localStorage,{accountId,currentOwner,sessionValid});
  hydrationStage="cloud_restore";
  // #1000: this device's cache is usually the cloud profile; confirm it by digest.
  let cached=null;if(currentOwner===accountId&&original){try{cached=JSON.parse(original)}catch{}}
  const existing=await confirmVerifiedProfile(hydrationClient,{userId:accountId,candidates:[cached]});
  if(!sessionValid())return;
  // Match the defaults installed by the game shell on the next load.
  const fresh={solved:{},historyBackup:{},badges:{},stars:{},performances:{},noHint:{},
   daily:{dates:{},rewards:{}},challenges:{},xp:0,skyScore:0,skyHistoryVersion:4,shards:3,catalogueOrigin:currentCatalogueOrigin};
  hydrationStage="cloud_initialize";
  // #876: an account whose signup carried a guest's progress starts from it, unless
  // this browser holds that guest's own progress (the usual path below then reads it,
  // and the server forgets the handoff).
  let localGuestEarned=false;
  if(!currentOwner&&original!==null){try{localGuestEarned=guestNeedsReconciliation(incoming,fresh)}catch{localGuestEarned=true}}
  const handed=!existing&&!localGuestEarned&&currentOwner!==accountId?await initializeCloudProfileFromHandoff(hydrationClient,{userId:accountId,sessionValid}):null;
  if(!sessionValid())return;
  let cloud=existing||handed||await initializeCloudProfile(hydrationClient,currentOwner===accountId?incoming:!currentOwner?guestAccountSeed(incoming,currentOwner,accountId,fresh):fresh,{userId:accountId,sessionValid,...(!currentOwner&&original!==null?{guestSource:{storage:localStorage,original}}:{})});
  if(!sessionValid())return;
  if(!existing&&localGuestEarned)void hydrationClient.rpc('lumen_initialize_profile_from_handoff',{p_expected_user_id:accountId}).then(()=>{},()=>{});
  // #1294: a new account claims the guest its signup carried, whichever browser confirmed.
  if(!existing)void hydrationClient.rpc('lumen_guest_merge_signup').then(({data})=>{if(data?.status==='merged'&&!data.replay)recordCloudDiagnostic('guest_ranking_merged',{scores:Number(data.scores)||0,kept:Number(data.kept)||0,signup:true})},()=>{});
  // An existing account must cover the guest before its cache can be replaced.
  if(currentOwner===accountId&&Object.values(cloud.canonicalQuestState||{}).some(entry=>entry?.resetRevision>0)){
   hydrationStage='canonical_start_recovery';
   await canonicalVictoryOutbox.retireQuestResets(accountId,cloud,{sessionValid,gridRevisionForQuest:id=>canonicalQuestById(id)?.gridRevision});
   if(!sessionValid())return;
   if(await installVerifiedQuestResets(localStorage,cloud,{userId:accountId,sessionValid})){
    location.reload();return;
   }
  }
  // Preserve both copies and use the existing conservative merge contract. An
  // ambiguous balance/receipt stays pending instead of silently resetting play.
  if(!currentOwner&&guestNeedsReconciliation(incoming,cloud)){
   hydrationStage='guest_reconciliation';
   let resolution;
   try{resolution=await reconcileCompatibleCloudProfiles(hydrationClient,localStorage,cloud,{userId:accountId})}
   catch(error){
    // The server refuses a client merge that carries canonical victories: nothing was
    // written, and its own acquisition recovery below adopts them with their authority.
    if(!['CLOUD_CAS_CONFLICT','QUEST_RUN_AUTHORITY_MISSING','QUEST_COMMAND_REQUIRED'].includes(error?.code))throw error;
    resolution={status:'blocked',reason:'cloud_cas_conflict'};
   }
   if(!sessionValid())return;
   if(resolution.status==='reconciled'||resolution.status==='cloud_dominant')cloud=resolution.profile;
   // #801: a historical guest whose shards/daily diverge from the verified
   // wallet can never be written by the client. Hand the exact bytes to the
   // server acquisition recovery, which unions positive achievements and keeps
   // shards, walletRevision, daily and receipts. A cache that carries an
   // account cursor without an owner is not a guest and stays held.
   if(resolution.status==='blocked'&&guestNeedsReconciliation(incoming,cloud)&&guestAcquisitionRecoveryEligible(incoming)&&localStorage.getItem('lumenProgressV1')===original){
    hydrationStage='guest_acquisition_recovery';
    try{
     const recovery=await reconcilePlayerAcquisitions(hydrationClient,localStorage,cloud,{userId:accountId,sessionValid});
     if(!sessionValid()||recovery.interrupted)return;
     if(recovery.status==='reconciled'){
      cloud=recovery.profile;guestRecovered=true;
      recordCloudDiagnostic('guest_acquisitions_recovered',{from:String(resolution.reason||'unknown').slice(0,48),domain:reconciliationFailureDiagnostic(resolution.reason).domain,memoryOnly:!!recovery.memoryOnly});
     }
    }catch(error){
     if(!sessionValid())return;
     recordCloudDiagnostic('acquisition_recovery_pending',hydrationFailureDiagnostic(error,hydrationStage));
    }
    hydrationStage='guest_reconciliation';
   }
   if(!guestRecovered&&guestNeedsReconciliation(incoming,cloud)){
    const fields=Array.isArray(resolution.fields)?[...new Set(resolution.fields.map(key=>Object.hasOwn(CLOUD_PROFILE_FIELDS,key)?key:'unknown_field'))].slice(0,8):[];
    const refusal=reconciliationFailureDiagnostic(resolution.reason,fields);
    recordCloudDiagnostic('hydration_reconciliation',{result:'blocked',reason:resolution.reason||'cloud_local_divergence',domain:refusal.domain,stage:hydrationStage,fields});
    cloudProfileFailure={reason:'partial_reconciliation',domain:refusal.domain,detail:refusal.reason};
    updateAuthUI();
    return;
   }
  }
  // Resume verified canonical victory intents before installing the cloud profile.
  // Keep unacknowledged entries on read/write failure; do not replay any other
  // legacy rewards or unknown account's snapshots.
  if(!sessionValid())return;
  if(!cloud.walletRevision&&await walletCommandsSupported(hydrationClient)){
   if(!sessionValid())return;
   hydrationStage='wallet_establish';
   const established=await submitWalletCommand(walletOutbox,hydrationClient,accountId,'wallet-establish-v1',{kind:'establish'},{sessionValid});
   if(!sessionValid())return;cloud=established.profile;
  }
  if(currentOwner===accountId){
   hydrationStage="wallet_pending_read";
   for(const entry of await walletOutbox.pending(accountId)){
    if(!sessionValid())return;
    hydrationStage="wallet_receipt_read";
    let read=await hydrationClient.rpc('lumen_get_wallet_command',{p_operation_id:entry.operationId,p_expected_user_id:accountId});
    if(!sessionValid())return;
    if(!read.error&&!read.data&&['hint','verify'].includes(entry.reward.request?.kind)){
     const walletState=await walletOutbox.inspect(accountId);
     if(!sessionValid())return;
     if(walletState.paused.some(p=>p.operationId===entry.operationId))continue;
     try{
      const replayed=await replayWalletCommand(hydrationClient,accountId,entry,{sessionValid});
      if(!sessionValid())return;read={data:replayed.receipt};
     }catch(error){
      if(!sessionValid())return;
      await walletOutbox.pause(accountId,entry,error);
      recordCloudDiagnostic('wallet_pending',{reason:'reconciliation'});continue;
     }
    }
    if(read.error||!read.data||!sameCloudProfile(read.data.request,entry.reward.request))continue;
    hydrationStage="wallet_profile_read";
    const latest=await loadVerifiedProfile(hydrationClient,{userId:accountId});if(!sessionValid())return;
    let cacheMatches=false;
    try{cacheMatches=read.data.version===1&&Number.isSafeInteger(read.data.revision)&&latest.walletRevision>=read.data.revision&&sameCloudProfile(JSON.parse(localStorage.getItem('lumenProgressV1')),latest)}catch{}
    hydrationStage="wallet_cache_restore";
    const cacheRecovered=cacheMatches||await recoverWalletCacheDurably(localStorage,latest,read.data,{userId:accountId,sessionValid});
    if(!sessionValid())return;
    if(cacheRecovered){
     hydrationStage="wallet_acknowledge";
     await walletOutbox.acknowledge(accountId,'wallet',entry.reward,entry.operationId,{sessionValid});
     if(!sessionValid())return;
     cloud=latest;
     recordCloudDiagnostic('wallet_cache_recovered',{verified:true});
     // The UI may have been constructed from the old cache before hydration.
     // Re-enter through the verified copy rather than leave stale cash in memory.
     if(!cacheMatches){location.reload();return}
    }
   }
  }
  const canonicalAttempt=attemptEngine.snapshot();
  const canonicalQuest=canonicalAttemptToResume(canonicalAttempt,canonicalQuestList(),{ownerId:currentOwner,accountId,progress:cloud});
  if(existing&&currentOwner===accountId&&canonicalQuest){
   hydrationStage="canonical_start_recovery";
   const repaired=await archiveCanonicalStartMetadata(localStorage,cloud,{quest:canonicalQuest,attempt:canonicalAttempt,legacyIndex:currentQuestPosition(),ownerId:currentOwner,accountId,sessionValid});
   if(!sessionValid())return;
   if(repaired.changed){recordCloudDiagnostic('canonical_start_metadata_archived',{fullSync:false});location.reload();return;}
  }
  // Only an actually verified authenticated read may release an auth pause.
  hydrationStage="canonical_replay";
  try{await canonicalVictoryOutbox.resume(accountId,{kind:'auth'})}catch{recordCloudDiagnostic("canonical_outbox_resume_pending",{reason:"storage"})}
  if(!sessionValid())return;
  const recovered=await replayCanonicalVictoryOutbox(canonicalVictoryOutbox,accountId,
   (questId,reward,options)=>commitCanonicalVictory(hydrationClient,questId,reward,options),{sessionValid,recoverCommitted:entry=>recoverQueuedCanonicalReceipt(accountId,hydrationClient,entry,sessionValid),
    onIssue:({kind,stage,errorCode})=>recordCloudDiagnostic("canonical_outbox_recovery_pending",{reason:kind,stage,errorCode})});
  if(!sessionValid())throw Error("Session changée pendant la reprise");
  hydrationStage="legacy_replay";
  try{await legacyVictoryOutbox.resume(accountId,{kind:'auth'})}catch{recordCloudDiagnostic('legacy_outbox_resume_pending',{reason:'storage'})}
  if(!sessionValid())return;
  const legacyRecovered=await replayLegacyVictoryOutbox(legacyVictoryOutbox,accountId,(questId,facts,id,options)=>commitLegacyVictoryCommand(hydrationClient,questId,facts,id,options).then(c=>{rememberLegacyAck(localStorage,accountId,c?.receipt);return c}),{sessionValid,recoverCommitted:entry=>recoverQueuedLegacyReceipt(accountId,hydrationClient,entry,sessionValid)});
  if(!sessionValid())return;
  if(legacyRecovered.length)recordCloudDiagnostic('legacy_outbox_replayed',{count:legacyRecovered.length});
  if(recovered.length||legacyRecovered.length){
   cloud=await loadVerifiedProfile(hydrationClient,{userId:accountId});
   if(!sessionValid()||!cloud)throw Error("Restauration cloud non vérifiée");
   recordCloudDiagnostic("canonical_outbox_replayed",{count:recovered.length});
  }
   const outstanding=(await canonicalVictoryOutbox.pending(accountId)).length;
   await refreshCanonicalOutboxNotice(accountId);
   if(!sessionValid())return;
  if(outstanding)recordCloudDiagnostic("canonical_outbox_pending",{count:outstanding});
  // Daily RPC is authoritative. Restore it BEFORE installing the full cloud snapshot,
  // otherwise a stale daily.dates snapshot erases days fetched during login.
  hydrationStage="daily_rpc";
  const [{data:dailyRows,error:dailyError},{data:engagementRows,error:engagementError}]=await Promise.all([
   lumenSupabase.rpc("lumen_get_daily"),
   lumenSupabase.rpc("lumen_get_engagement")
  ]);
  if(!sessionValid())return;
  if(dailyError)throw Error("Daily history unavailable: "+dailyError.message);
  if(engagementError)throw Error("Daily rewards unavailable: "+engagementError.message);
  hydrationStage="daily_reconcile";
  const reconciled=reconcileDailyIntoCloudProfile(cloud,dailyRows,engagementRows);
   if(reconciled.changed&&!cloud.walletRevision){
   hydrationStage="daily_cloud_commit";
   cloud=await compareAndSwapCloudProfile(hydrationClient,reconciled.profile,cloud,{userId:accountId});
   if(!sessionValid())return;
  }
  hydrationStage="owner_backup";
  // A brand-new browser or an account switch has no authoritative local
  // progress for this account. Preserve its guest/previous-account snapshot,
  // then install the authenticated cloud without comparing different owners.
  const switchingOwner=currentOwner!==accountId;
  const currentLocal=localStorage.getItem("lumenProgressV1");
  // #711: every switch used to add a full copy of the previous profile, never
  // removed, until the localStorage quota refused all further switches. Reuse an
  // identical verified copy, else fall back to a verified IndexedDB copy (same
  // rule for the board archive below).
  if(switchingOwner&&currentLocal){
   await preserveRecoverySnapshot(localStorage,"lumenBeforeAccountSwitch_",currentLocal);
   if(!sessionValid())return;
  }
  if(switchingOwner&&attemptEngine.snapshot()){
   {const attemptRaw=localStorage.getItem(attemptEngine.storageKey);if(attemptRaw!==null)await preserveRecoverySnapshot(localStorage,'lumenBeforeAccountSwitchAttempt_',attemptRaw)}
   if(!sessionValid())return;
  }
  // Local play may advance while initialization/daily reads are in flight.
  // Recheck the latest bytes, not just the guest captured before those awaits.
  if(switchingOwner&&!currentOwner&&currentLocal&&!(guestRecovered&&currentLocal===original)&&guestNeedsReconciliation(JSON.parse(currentLocal),cloud)){
   hydrationStage='guest_changed_during_hydration';
   throw Error('Progression invitée conservée : nouveaux acquis à synchroniser');
  }
  if(switchingOwner&&canonicalResumeOwner&&canonicalResumeOwner!==accountId){
   {const attemptRaw=localStorage.getItem(attemptEngine.storageKey);if(attemptRaw!==null)await preserveRecoverySnapshot(localStorage,'lumenBeforeAccountSwitchAttempt_',attemptRaw)}
   if(!sessionValid())return;
   attemptEngine.clear();canonicalActiveQuest=null;canonicalResumeOwner=null;replayMode=false;
  }
  hydrationStage="local_reconciliation";
  let reconciliationFailure=null;
  let favourableRecovery=null;
  let retryAcquisitions=false;
  if(currentLocal&&existing&&!switchingOwner){
   let conflict=false;
   try{conflict=!cloudSafelyCoversLocal(JSON.parse(currentLocal),cloud)}catch{conflict=true}
   if(conflict){
    let resolution;
    try{
     resolution=await reconcileDominantLocalProfile(hydrationClient,localStorage,cloud,{userId:accountId});
     if(!sessionValid())return;
     if(resolution.status==="blocked"&&["missing_cloud_achievements","mutable_balance","mutable_ledger"].includes(resolution.reason)){
      hydrationStage="bidirectional_reconciliation";
      resolution=await reconcileCompatibleCloudProfiles(hydrationClient,localStorage,cloud,{userId:accountId});
      if(!sessionValid())return;
     }
    }catch(error){
     if(!sessionValid())return;
     if(!['QUEST_COMMAND_REQUIRED','QUEST_RUN_AUTHORITY_MISSING','WALLET_COMMAND_REQUIRED','CLOUD_CAS_CONFLICT'].includes(error?.code))throw error;
     resolution={status:'blocked',reason:'reward_conflict'};
    }
    if(resolution.status==='blocked'){
     try{
      const recovery=await reconcilePlayerAcquisitions(hydrationClient,localStorage,cloud,{userId:accountId,sessionValid});
      if(!sessionValid()||recovery.interrupted)return;
      if(recovery.status==='reconciled'){resolution=recovery;favourableRecovery=recovery;}
      else retryAcquisitions=recovery.reason==='cloud_local_divergence';
     }catch(error){
      if(!sessionValid())return;
      // #1410: a saturated server says nothing about the profiles. Not a conflict:
      // the verified owner continues on this device and the start is retried later.
      if(isServerOutage(error))throw error;
      recordCloudDiagnostic('acquisition_recovery_pending',hydrationFailureDiagnostic(error,hydrationStage));
      retryAcquisitions=error?.code!=='22023';
     }
    }
    const fields=Array.isArray(resolution.fields)?[...new Set(resolution.fields.map(key=>Object.hasOwn(CLOUD_PROFILE_FIELDS,key)?key:'unknown_field'))].slice(0,8):[];
    const knownConflictQuest=typeof resolution.conflictId==='string'?canonicalQuestList().find(quest=>quest.id===resolution.conflictId||Number.isSafeInteger(quest.legacyIndex)&&String(quest.legacyIndex)===resolution.conflictId):null;
    const conflictKeys=Array.isArray(resolution.conflictKeys)?[...new Set(resolution.conflictKeys.map(key=>
     ['solved','stars','performance','performances','badges','awards','run','version','attempts','lastQualifiedAt','lastQualifiedDay','bestTime','bestSeconds','time'].includes(key)?key:'unknown_field'))].slice(0,8):[];
    const refusal=resolution.status==="blocked"?reconciliationFailureDiagnostic(resolution.reason,fields):null;
    if(refusal)reconciliationFailure=refusal;
    recordCloudDiagnostic("hydration_reconciliation",{result:resolution.status,reason:resolution.reason||"none",...(refusal?{domain:refusal.domain}:{}),stage:hydrationStage,fields,conflictId:knownConflictQuest?resolution.conflictId.slice(0,96):null,conflictKeys});
    if(resolution.status==="reconciled"||resolution.status==="cloud_dominant")cloud=resolution.profile;
   }
  }
  let achievementRecoveryFailure=null;
  // When full reconciliation is blocked, recover only server-verified
  // achievements. The routine backs up the old local snapshot and never
  // overwrites local currencies, daily ledger, or conflicting rewards.
  // This is a partial display recovery, NOT a completed cloud sync.
  if(currentLocal&&existing&&!switchingOwner&&!favourableRecovery&&!retryAcquisitions){
   let covered=false;
   try{covered=cloudSafelyCoversLocal(JSON.parse(localStorage.getItem("lumenProgressV1")),cloud)}catch{}
   if(!covered){
    hydrationStage="achievement_recovery";
    try{
     const partial=await reconcileCloudAchievementsDurably(localStorage,cloud,{sessionValid});
     if(!sessionValid()||partial.interrupted)return;
     if(partial.changed){
      recordCloudDiagnostic("cloud_achievements_locally_recovered",{fullSync:false});
      location.reload();
      return;
     }
    }catch(error){
     if(!sessionValid())return;
     const details=achievementRecoveryDiagnostic(error);
     // Only a public catalogue identity can enter local diagnostics; never echo
     // a profile's arbitrary keys, provider message, values or storage payload.
     const knownQuest=canonicalQuestList().find(quest=>quest.id===error?.conflictId);
     if(knownQuest)details.conflictId=knownQuest.id;
     achievementRecoveryFailure=details.reason;
     const failure=hydrationFailureDiagnostic(error,hydrationStage);
     recordCloudDiagnostic("cloud_achievements_recovery_blocked",{...details,domain:failure.domain,stage:failure.stage});
    }
   }
  }
  // Achievements may be recovered while balances or immutable reward
  // histories still disagree. Never attempt the unsafe full replacement,
  // and do not report this expected protection as an auth failure.
  if(currentLocal&&existing&&!switchingOwner&&!favourableRecovery){
   let fullyCovered=false;
   try{fullyCovered=cloudSafelyCoversLocal(JSON.parse(localStorage.getItem("lumenProgressV1")),cloud)}catch{}
   if(!fullyCovered){
    if(!sessionValid())return;
    cloudProfileFailure={reason:"partial_reconciliation",detail:achievementRecoveryFailure||reconciliationFailure?.reason||"cloud_local_divergence",domain:achievementRecoveryFailure?reconciliationFailureDiagnostic(achievementRecoveryFailure).domain:reconciliationFailure?.domain||'profile'};
    canonicalRecoveryContext={userId:accountId,client:hydrationClient,generation:hydrationGeneration,
     retryAcquisitions,
     confirmedQuestIds:cloudProfileFailure.domain==='wallet'&&!achievementRecoveryFailure?
      canonicalQuestList().filter(quest=>quest.legacyIndex!==null?!!cloud.solved?.[quest.legacyIndex]:!!cloud.canonicalQuestState?.[quest.id]?.solved).map(quest=>quest.id):[]};
    recordCloudDiagnostic("hydration_partial_reconciliation_pending",{profileReady:false,...reconciliationFailureDiagnostic(cloudProfileFailure.detail),domain:cloudProfileFailure.domain,stage:hydrationStage});
    renderDaily();updateAuthUI();refreshJourney();
    canonicalRecovery.schedule();
    if(retryAcquisitions)acquisitionRecovery.schedule();
    return;
   }
  }
  hydrationStage="local_install";
  let changed;
  if(favourableRecovery){
   // Already archived, merged, re-read and installed for this owner. Refresh
   // the single live progress object without forcing a document restart.
   changed=false;
   lumenProgress=structuredClone(cloud);
   sequentialSolvedCount=normalizeSequentialProgress();
  }else if(switchingOwner){
   // The previous local state has been backed up and verified above.
   // Do not let a different owner (or anonymous starter state) block login.
   if(currentLocal!==null)localStorage.removeItem("lumenProgressV1");
   try{
    changed=installCloudProfileLocally(localStorage,cloud);
    localStorage.setItem(ownerKey,accountId);
    if(localStorage.getItem(ownerKey)!==accountId)throw Error("Propriétaire cloud local non vérifié");
   }catch(error){
    if(currentLocal!==null&&localStorage.getItem("lumenProgressV1")===null)
     localStorage.setItem("lumenProgressV1",currentLocal);
    throw error;
   }
  }else changed=installCloudProfileLocally(localStorage,cloud);
  cloudProfileBaseline=cloud;
  if(changed==="memory_only"){
   // Cloud is verified; a full localStorage must not deadlock signed-in play.
   // The authoritative cloud snapshot is installed in memory without reload.
   lumenProgress=structuredClone(cloud);
   sequentialSolvedCount=normalizeSequentialProgress();
   recordCloudDiagnostic("hydration_local_quota_bypass",{cloudVerified:true});
  }else if(changed){
   if(!acquisitionRetryContinuation&&!(switchingOwner&&existing)){recordCloudDiagnostic("hydration_reload",{stage:"local_install"});location.reload();return}
   // A lost response may already have committed the union. An existing-account
   // ownership handoff also refreshes the live view without a document restart.
   lumenProgress=structuredClone(cloud);sequentialSolvedCount=normalizeSequentialProgress();
  }
  cloudProfileFailure=null;
  cloudProfileReady=true;
  // #1101: a verified profile is the last condition of an idle sky; the closure
  // pop-up and recaps may now be claimed (listener below, after module evaluation).
  setTimeout(()=>globalThis.document?.dispatchEvent?.(new Event('lumen:profile-ready')));
  verifiedOfflineOwnerId=lumenUser?.id??null;
  if(networkUnavailable)setNetworkUnavailable(false);
  try{sessionStorage.removeItem('lumenOutageStreakV1')}catch{}
  if(navigator.onLine!==false)rememberVerifiedOfflineOwner(localStorage,verifiedOfflineOwnerId,Date.now(),cloud);
  acquisitionRecoveryAttempts=0;
  // Resume the verified catalogue frontier after ownership handoff or from an
  // idle campaign selection. Started runs and replays retain their identity.
  if(existing)resumeHydratedCampaignSelection({ownershipChanged:switchingOwner});
  resumeCanonicalCampaignBoundary();
   canonicalRecovery.schedule();
  void afterVerifiedHydration();
  // Do not claim hydration is fully synchronized until the quest mirror is
  // repaired and read back. Preserve the full profile on partial failure.
  hydrationStage="mirror_readback";
  let mirror;
  try{mirror=await verifyLegacyProgressMirror()}catch(error){
   if(!sessionValid()){
    recordCloudDiagnostic("hydration_session_interrupted",{domain:"session",reason:"session_changed",stage:hydrationStage});
    return;
   }
   throw error;
  }
  if(!sessionValid()){
   recordCloudDiagnostic("hydration_session_interrupted",{domain:"session",reason:"session_changed",stage:hydrationStage});
   return;
  }
  if(!mirror.ok){
   recordCloudDiagnostic("legacy_mirror_failed",{kind:mirror.reason,pending:Number(mirror.pending||0)});
   preserveUnsyncedCloudProgress("legacy-mirror-failed");
   cloudProfileFailure={reason:"legacy_mirror",detail:mirror.reason};
  }else recordCloudDiagnostic("legacy_mirror_verified",{count:mirror.count});
  recordCloudDiagnostic("hydration_ready",{profileReady:true,legacyMirrorVerified:mirror.ok});
  renderDaily();
  refreshJourney();updateAuthUI();
  // #1115: the V2 arrival is Mon ciel, already open before the account is ready;
  // read the Play review grant now instead of waiting for Mon ciel to be reopened.
  if(document.getElementById('mapModal')?.hidden===false)void refreshPlayReviewMap();
  resumeCanonicalVictoryAfterHydration(accountId,hydrationClient);
  if(favourableRecovery||acquisitionRetryContinuation)scheduleCloudProfile();
  maybeShowStreakLoss();
  const gate=document.getElementById("accountOptin");if(gate){const wasVisible=!gate.hidden;gate.hidden=true;if(wasVisible)showAccountSavedConfirmation()}
 }catch(e){if(!sessionValid())return;recordCloudDiagnostic("hydration_failed",{errorCode:String(e?.code||e?.status||"unknown").slice(0,48),errorName:String(e?.name||"unknown").slice(0,48),stage:String(e?.stage||hydrationStage).slice(0,48),reason:e?.message?.startsWith("Profil local divergent")?"local_divergence":e?.message?.startsWith("Daily history unavailable")?"daily_history":e?.message?.startsWith("Daily rewards unavailable")?"daily_rewards":e?.message?.startsWith("Impossible de restaurer le profil")?"cloud_restore":e?.message?.startsWith("Sauvegarde cloud impossible")?"cloud_cas":"other",kind:e?.code==="LOCAL_STORAGE_QUOTA"||e?.name==="QuotaExceededError"||e?.code===22?"local_quota":"other",...hydrationFailureDiagnostic(e,hydrationStage)});cloudProfileFailure={reason:"restore_failed"};updateAuthUI();console.warn("Lumen cloud-first auth synchronization failed; progress locked",e);if(e?.network||isNetworkFailure(e))enterNetworkUnavailable('hydration');else if(e?.outage||isServerOutage(e))enterNetworkUnavailable('server_busy')}
},holdLegacyMergeForFullRestore:async()=>true},{setTimeout,console,qaMode,bootAuthLink});
let skipFirstGridTutorial=false;
try{skipFirstGridTutorial=localStorage.getItem(qaKey('lumenSkipFirstGridTutorial'))==='1'}catch(_){}
function skipFirstGridGuidance(){
 if(levelIndex!==0||socialChallenge)return;
 skipFirstGridTutorial=true;
 try{localStorage.setItem(qaKey('lumenSkipFirstGridTutorial'),'1')}catch(_){}
 learningTip=null;
 updateScriptedLearning();
 configureLearningMode();
 render();
}
function tutorialCompletedProof(){
 try{if(localStorage.getItem(qaKey("lumenTutorialCompletedV1"))==="1")return true}catch(_){}
 return !!(lumenProgress?.solved?.[0]&&lumenProgress?.solved?.[1]);
}
function markTutorialCompleted(){
 try{localStorage.setItem(qaKey("lumenTutorialCompletedV1"),"1")}catch(_){}
}
function skipTutorialReplay(){
 if(learningReplayActive()&&tutorialCompletedProof()){finishLearningReplay();return}
 skipFirstGridGuidance();
}
const {renderTutorial,openTutorial,closeTutorial,setupTutorial}=createTutorial(()=>activeQuestOrdinal()<=QUEST_MILESTONES.skyTourAfter,{tutorialSeenKey:qaActive?"lumenQaTutorialSeen":"lumenTutorialSeen",canSkip:()=>activeQuestOrdinal()===1||tutorialCompletedProof()&&!qaFresh,onSkip:skipTutorialReplay});
let authSessionPending=true;

// #316: Self-service erasure is deliberately unavailable until the server
// can guarantee complete deletion of all verified Lumen identities.
async function clearErasedLumenDeviceData({includeSession=false}={}){
 // Only Lumen-owned storage: never clear the origin indiscriminately. The
 // Lumen Supabase session is removed only once the sign-in account is deleted.
 for(const store of [localStorage,sessionStorage]){
  for(const key of Object.keys(store)){
   if(/^lumen/i.test(key) && (includeSession || !/^lumenSupabase/i.test(key)))store.removeItem(key);
  }
 }
 // IndexedDB names are browser-dependent. Never delete unknown databases.
 if(typeof indexedDB.databases==='function'){
  const databases=await indexedDB.databases();
  for(const db of databases){
   if(!/^lumen/i.test(db.name||''))continue;
   await new Promise((resolve,reject)=>{
    const request=indexedDB.deleteDatabase(db.name);
    request.onsuccess=resolve;
    request.onerror=()=>reject(request.error||new Error('Local database deletion failed'));
    request.onblocked=()=>reject(new Error('Close other Lumen tabs to erase local data'));
   });
  }
 }
}

function wireLumenErasureControls(){
 const open=document.getElementById('eraseLumenAccount');
 const panel=document.getElementById('eraseLumenConfirmPanel');
 const input=document.getElementById('eraseLumenConfirmText');
 const status=document.getElementById('eraseLumenStatus');
 const execute=document.getElementById('eraseLumenExecute');
 const cancel=document.getElementById('eraseLumenCancel');
 if(!open||!panel||!input||!status||!execute||!cancel)return;
 const refresh=()=>{open.hidden=!lumenUser||!lumenSupabase;};
 open.addEventListener('click',()=>{panel.hidden=false;input.value='';status.textContent='';input.focus()});
 cancel.addEventListener('click',()=>{panel.hidden=true;input.value='';status.textContent=''});
 execute.addEventListener('click',async()=>{
  if(execute.disabled)return;
  if(!lumenUser||!lumenSupabase){status.textContent='Connecte-toi à ton compte Lumen.';return}
  if(input.value!=='SUPPRIMER'){status.textContent='Saisis exactement SUPPRIMER.';return}
  const ownerId=lumenUser.id,client=lumenSupabase,generation=cloudHydrationGeneration;
  const sameSession=()=>lumenUser?.id===ownerId&&lumenSupabase===client&&cloudHydrationGeneration===generation;
  const requireSession=()=>{if(!sameSession())throw Error('La session a changé. Les données de cet appareil sont conservées.');};
  execute.disabled=true;status.textContent='Suppression en cours…';
  try{
   if(localStorage.getItem('lumenCloudOwnerId')!==ownerId)throw Error('Attends la restauration de ton compte avant de supprimer ses données.');
   const {data:sessionData,error:sessionError}=await client.auth.getSession();
   requireSession();
   const token=sessionData?.session?.access_token;
   if(sessionError||!token||sessionData?.session?.user?.id!==ownerId)throw Error('Session expirée : reconnecte-toi.');
   const response=await fetch(LUMEN_SUPABASE_URL+'/functions/v1/lumen-self-erasure',{
    method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token,apikey:LUMEN_SUPABASE_KEY},
    body:JSON.stringify({confirmation:'SUPPRIMER'})
   });
   requireSession();
   if(!response.ok)throw Error('Suppression non terminée. Aucune confirmation de suppression ne peut être donnée. Contacte le support.');
   const acknowledgement=await response.json();
   requireSession();
   if(acknowledgement?.status!=='erased'||acknowledgement?.scope!=='lumen'||acknowledgement?.details!=='erased')
    throw Error('Confirmation d’effacement absente. Les données de cet appareil sont conservées.');
   // The SDK sign-out can wait on its auth lock or a revoked session forever once
   // the server deleted the account: bound it. A deleted account's local session
   // is dead, so its device cleanup also removes the stored session and reloads.
   const accountDeleted=acknowledgement?.accountDeleted===true;
   const signedOut=await Promise.race([signOut(),new Promise(resolve=>setTimeout(()=>resolve({ok:false,reason:'timeout'}),6000))]);
   if(!accountDeleted&&(!signedOut?.ok||lumenUser||lumenSupabase!==client||localStorage.getItem('lumenCloudOwnerId')!==ownerId))
    throw Error('Effacement serveur confirmé. Nettoyage de cet appareil interrompu : vérifie la session puis contacte le support.');
   await clearErasedLumenDeviceData({includeSession:accountDeleted});
   status.textContent=acknowledgement?.accountDeleted===true?'Ton compte et tes données Lumen sont supprimés.':'Données Lumen supprimées sur le serveur et cet appareil.';
   location.reload();
  }catch(error){status.textContent=error.message||'La suppression a échoué.'}
  finally{execute.disabled=false;refresh()}
 });
 const authObserver=new MutationObserver(refresh);
 authObserver.observe(document.getElementById('mobileAuthStatus')||open,{childList:true,subtree:true,characterData:true});
 refresh();
}

function hasLocalProfile(){
 try{
  const profile=JSON.parse(localStorage.getItem('lumenProgressV1'));
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  return isRecord(profile?.solved)&&isRecord(profile?.badges);
 }catch{return false}
}
function offlineStartupUser(){
 if(qaActive||navigator.onLine!==false||document.getElementById('accountSwitchHold').dataset.unverifiedOwner||!hasLocalProfile())return null;
 return preparedOfflineUser(localStorage,{offline:true});
}
let lumenSupabase=null,lumenUser=offlineStartupUser(),lumenCloudReady=false,lumenEntitlements=[],lumenEntitlementsState='idle',lumenCapabilities=[];
// Use the SDK's existing persistent store directly: its default write probe can
// reject a full but readable store and silently hide a valid saved session.
// Token refresh/rotation, validation and the canonical storage key stay SDK-owned.
try{if(!previewDay)lumenSupabase=window.supabase.createClient(LUMEN_SUPABASE_URL,LUMEN_SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,storage:localStorage}})}catch(e){console.warn("LUMEN cloud unavailable",e)}
// #1458: emergency pauses. Known ones apply before the first call; see refreshModulePauses.
const modulePauses=createModulePauses({storage:qaActive||previewDay?null:localStorage,onChange:changed=>onModulePauses(changed)});
applyStillness(window,modulePauses.isPaused('animations'));
// #1463: one bound for both sessions; a paused call never counts as traffic.
const serviceLoad=createServiceLoad();
guardPausedCalls(governServiceCalls(lumenSupabase,serviceLoad,{owner:()=>'account:'+(lumenUser?.id??'')}),modulePauses);
function onModulePauses(changed){
 if(changed.includes('animations'))applyStillness(window,modulePauses.isPaused('animations'));
 if(changed.includes('daily')){dailyTodayMemo=null;void refreshDailyEntry()}
 if(changed.includes('social'))void socialNotifications.refresh({force:true});
}
function refreshModulePauses(){
 if(!lumenSupabase||qaActive||previewDay||automatedBrowser()||document.hidden||navigator.onLine===false)return;
 void modulePauses.refresh(()=>lumenSupabase.rpc('lumen_paused_modules'));
}
// #1294: a guest's ranking session, apart from the account session (own storage
// key, never reads the sign-in URL). Inert while the server switch is closed.
// #1503: never in an automated browser, whose tests would look like players who stopped.
const guestRanking=lumenSupabase&&!automatedBrowser()?createGuestRanking({publicClient:lumenSupabase,storage:localStorage,
 createClient:()=>guardPausedCalls(governServiceCalls(window.supabase.createClient(LUMEN_SUPABASE_URL,LUMEN_SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storage:localStorage,storageKey:GUEST_AUTH_KEY}}),serviceLoad,{owner:()=>'guest:'+(guestRanking?.current?.()?.owner??'')}),modulePauses)}):null;
let lumenNickname="";

let accountOfferSignInPending=false;
let accountEmailMode="signup";
let accountSignupSubmitting=false;
let accountSignupConfirmedPending=false;
let accountOfferRevision=0;
const accountRequestPendingCopy=()=>t('account.requestPending');
function setSignupConfirmation(pending){
 accountSignupConfirmedPending=pending;
 const panel=document.getElementById("accountSignupConfirmation"),fields=document.getElementById("accountEmailAuth"),submit=document.getElementById("accountPasswordSubmit");
 if(panel)panel.hidden=!pending;
 if(fields)for(const el of fields.querySelectorAll("label,input,.account-password-wrap,#accountPasswordSubmit"))el.hidden=pending;
 if(submit)submit.disabled=pending||accountSignupSubmitting;
 if(pending){
  const password=document.getElementById("accountPassword");if(password)password.value="";
  const status=document.getElementById("accountEmailStatus");
  if(status)status.textContent=t('account.confirmationStatus');
 }
}

// #1365: what the account screen gives back when it closes (the game it interrupted),
// and where it was asked from (#1360 funnel category).
let accountOfferResume=null,accountOfferSource='menu';
function accountOfferKey(name){return qaKey("lumenAccountOffer"+name)}
function showAccountSavedConfirmation(){const toast=document.getElementById("accountSavedToast");if(!toast)return;toast.hidden=false;setTimeout(()=>{toast.hidden=true},2200)}
function accountOfferMilestone(){return QUEST_MILESTONES.discovery}
function accountDiscoveryCopy(){return t('account.voluntaryCopy')}
// #1360: the guest journey at the account wall (its own session, audience opt-out).
// After a reload the wall can open before the guest session is read back: wait for it.
function guestMeasureSession(){
 const g=guestRankingSession();if(g||lumenUser||qaActive||!guestRanking)return g;
 return guestRanking.restore().then(()=>guestRankingSession(),()=>null);
}
// #1504: the last known state of a guest's journey (device only until a guest session exists).
const guestJourney=createGuestJourney({optedOut:()=>audienceOptedOut(),session:guestMeasureSession,
 mode:()=>lumenUser?'account':qaActive||authSessionPending||!guestRanking||learningReplayActive()?'off':'guest',
 attempt:()=>attemptEngine.snapshot(),questOf:a=>typeof a.questId==='number'?canonicalQuestForLegacy(a.questId-1)?.id:a.questId,platform:()=>audiencePlatformNow(),version:()=>appVersion(),
 queue:()=>guestRanking.queue(),entry:()=>guestEntry(window,audiencePlatformNow()),shownAt:performance.timeOrigin});
for(const type of ['error','unhandledrejection'])addEventListener(type,event=>{const kind=journeyErrorKind(event);if(kind)guestJourney.error(kind)},true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')guestJourney.background();else guestJourney.foreground()});
addEventListener('pagehide',()=>guestJourney.background());
addEventListener('pageshow',()=>guestJourney.foreground());
// #1507: the first arrival, sent once when an identity exists (guest, or a new account).
const acquisition=createAttributionSender({storage:localStorage,optedOut:()=>audienceOptedOut(),
 platform:()=>{const p=audiencePlatformNow();return p==='android_app'?p:p==='ios_pwa'?'iphone':null}});
async function sendAcquisition(){
 if(qaActive||authSessionPending||!lumenSupabase)return;
 await acquisition.send(lumenUser?lumenSupabase:(await guestMeasureSession())?.client);
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void sendAcquisition().catch(()=>{})});
const signupFunnel=createSignupFunnel({optedOut:()=>audienceOptedOut(),session:guestMeasureSession,
 onStep:step=>guestJourney.act(step.startsWith('cta_')?'signup':step)});
// #1365: playing never requires an account. The account is offered, never imposed:
// a spontaneous invitation at the first success of quest 6, then at the end of a
// constellation, at most once every 72 h in total (kept on the device), shown between
// two quests only. Banner, ranking and Défis ask explicitly and are never paced.
const invitePacing=createInvitePacing({storage:localStorage,key:qaKey('lumenAccountInviteV1')});
function guestInviteEligible(){return !lumenUser&&!qaActive&&!authSessionPending&&!socialChallenge&&!learningReplayActive()}
const accountInvite=createAccountInvite({document,t,
 onShown:source=>{invitePacing.mark(source);trackLumenEvent("account_invite_shown",null,{source,milestone:solvedCount(),qa:qaActive});signupFunnel.step('invite_shown',source)},
 onContinued:source=>{trackLumenEvent("account_invite_continue",null,{source,qa:qaActive});signupFunnel.step('invite_continue',source)},
 onSignup:(source,resume)=>openAccountFrom(source,'signup',resume),
 onSignin:(source,resume)=>openAccountFrom(source,'login',resume)});
// An explicit request for an account. Closing it, or an error, gives the game back.
function openAccountFrom(source,mode='signup',resume=null){
 if(lumenUser){resume?.();return false}
 accountOfferSource=INVITE_SOURCES.includes(source)?source:'menu';
 accountOfferResume=resume;
 openEmailAccountOffer(mode,true);
 return true;
}
// #1355: where to go back once signed in (this tab, also after a Google redirect).
// Only the Défis screen asks for it; kept one hour at most.
const AUTH_RETURN_KEY='lumenAuthReturnV1';
function rememberAuthReturn(target){try{sessionStorage.setItem(AUTH_RETURN_KEY,JSON.stringify({target,at:Date.now()}))}catch{}}
function consumeAuthReturn(){
 try{const raw=sessionStorage.getItem(AUTH_RETURN_KEY);if(!raw)return null;sessionStorage.removeItem(AUTH_RETURN_KEY);
  const v=JSON.parse(raw);return v?.target==='daily'&&Number.isFinite(v.at)&&Date.now()-v.at<3600000?'daily':null}catch{return null}
}
// #1355: Défis is played with an account; a guest gets the invitation, never an error.
function renderDailyGuestInvite(host){
 const panel=document.createElement('section');panel.className='v2-competition-guest';panel.dataset.competitionGuest='true';
 const go=mode=>{rememberAuthReturn('daily');v2Rankings?.close();openAccountFrom('daily',mode,()=>openV2Rankings())};
 renderInvite(panel,'daily',{document,t,onSignup:()=>go('signup'),onSignin:()=>go('login')});
 host.append(panel);
 trackLumenEvent("account_invite_shown",null,{source:'daily',qa:qaActive});signupFunnel.step('invite_shown','daily');
}
// #1365: « Envie de choisir ton pseudo ? » under a ranking read by a guest.
function nicknameInvite(){
 if(lumenUser||qaActive)return null;
 const line=document.createElement('p');line.className='v2-nickname-invite';line.dataset.nicknameInvite='true';
 const copy=document.createElement('span');copy.textContent=t('invite.nickname');
 const action=document.createElement('button');action.type='button';action.textContent=t('invite.signup');
 action.onclick=()=>{v2Rankings?.close();openAccountFrom('ranking','signup')};
 line.append(copy,action);return line;
}
// #1365: in Mon ciel, once a guest has won a quest, a discreet line offers the account.
function skyAccountBanner(){
 if(lumenUser||qaActive||authSessionPending||solvedCount()<1)return null;
 const line=document.createElement('p');line.className='v2-sky-account';line.dataset.skyAccount='true';
 const copy=document.createElement('span');copy.textContent=t('invite.skyBanner');
 const action=document.createElement('button');action.type='button';action.textContent=t('invite.signupFree');
 action.onclick=()=>openAccountFrom('sky_banner','signup');
 line.append(copy,action);return line;
}
let guestInviteMoment=null;
function noteGuestInviteMoment(quest,firstCompletion){
 guestInviteMoment=null;
 if(!guestInviteEligible()||!quest)return;
 const group=canonicalConstellationQuests(quest.constellationId);
 guestInviteMoment=inviteMomentFor({quest,firstCompletion,discovery:QUEST_MILESTONES.discovery,
  constellationComplete:group.length>0&&group.every(q=>questIsCompleted(lumenProgress,q.id))});
}
// Leaving the result screen of such a victory: the invitation, then `next` (the quest
// that was coming) on « Continuer à jouer », on closing the account screen or after it.
function maybeInviteAfterVictory(next){
 const moment=guestInviteMoment;guestInviteMoment=null;
 if(!moment||!guestInviteEligible()||!invitePacing.due())return false;
 closeInstallOffers();
 return accountInvite.show(moment,{onContinue:next});
}
// #1380: « Et si tu défiais un ami ? » at two moments of pride (challenge-invite.js): the
// first constellation completed, then a first mastery at the first attempt on another grid.
// Noted at the victory, shown on its result screen once the celebration is over, through
// the existing « Défier » journey. Never over another dialog, never before the account
// invitation of the same victory, at most once every seven days (kept on the device).
const CHALLENGE_INVITE_DELAY_MS=600;
const challengeInviteMemory=createChallengeInviteMemory({storage:localStorage,key:qaKey(CHALLENGE_INVITE_KEY)});
let challengeInvitePending=null,challengeInviteTimer=null,challengeInviteShown=false;
function completedConstellationCount(){
 let count=0;
 for(const entry of CONTENT_CONSTELLATIONS){const group=canonicalConstellationQuests(entry.id);if(group.length&&group.every(q=>questIsCompleted(lumenProgress,q.id)))count++}
 return count;
}
// Called right after configureVictoryChallenge: the same eligibility as « Défier ».
function noteChallengeInviteMoment(quest,firstCompletion){
 challengeInvitePending=null;
 if(!quest||socialChallenge||learningReplayActive())return;
 const offer=lastChallengeOffer,group=canonicalConstellationQuests(quest.constellationId);
 const moment=challengeInviteMoment({questId:quest.id,eligible:!!offer?.eligibility?.canChallenge,
  closesConstellation:!!firstCompletion&&group.length>0&&group.every(q=>questIsCompleted(lumenProgress,q.id)),
  completedConstellations:completedConstellationCount(),
  masteryFirstPlay:!!offer?.eligibility?.remarkable&&offer.eligibility.firstPlay!==false,memory:challengeInviteMemory});
 if(moment)challengeInvitePending={moment,questId:quest.id,attemptId:attemptEngine.snapshot()?.attemptId??null,owner:lumenUser?.id??null};
}
function challengeInviteBlocked(){
 return accountOverlayVisible()||installOverlayVisible(["installOptin","pushOptin","challengeShareModal","challengeNameModal","challengeResultModal","badgeUnlockOverlay","autoCrossUnlockOverlay","autonomyOverlay","tutorialOverlay"])||
  chapterCelebration.active()||playInvitation.active();
}
function maybeShowChallengeInvite(){
 const pending=challengeInvitePending;challengeInvitePending=null;
 if(!pending)return false;
 const host=document.getElementById('skyReveal'),share=document.getElementById('successShare');
 if(!celebrated||!host||host.hidden||host.dataset.sync||host.classList.contains('mastery-prelude-playing'))return false;
 if(activeQuest()?.id!==pending.questId||(attemptEngine.snapshot()?.attemptId??null)!==pending.attemptId||(lumenUser?.id??null)!==pending.owner)return false;
 if(!lastChallengeOffer?.eligibility?.canChallenge||!share||share.hidden||share.disabled)return false;
 // The account invitation of this victory (shown when leaving the result) comes first.
 if(guestInviteMoment&&guestInviteEligible()&&invitePacing.due())return false;
 if(challengeInviteBlocked()||friendsShareMemory.shownThisSession()||!challengeInviteMemory.due()||!challengeInvite.show())return false;
 challengeInviteShown=true;challengeInviteMemory.mark(pending.moment,pending.questId);
 return true;
}
function clearChallengeInvite(){challengeInvitePending=null;clearTimeout(challengeInviteTimer);challengeInvite.close()}
// « Défier un ami » opens the existing journey (name if needed, link, share); cancelling
// the share leaves the result screen as it was. « Continuer sans partager » gives it back.
const challengeInvite=createChallengeInvite({document,
 onAccept:()=>document.getElementById('successShare')?.click(),
 onDecline:()=>document.getElementById('skyRevealNext')?.focus?.({preventScroll:true})});
document.getElementById('skyReveal')?.addEventListener('lumen:celebration-end',()=>{
 clearTimeout(challengeInviteTimer);
 if(challengeInvitePending)challengeInviteTimer=setTimeout(maybeShowChallengeInvite,CHALLENGE_INVITE_DELAY_MS);
});
// #1402: « Lumen, c'est plus sympa entre amis ! » (friends-share.js): a generic share of the
// game through « Partager Lumen », from the second completed constellation, in a second
// session or later. Noted at the victory, shown on its result screen once the celebration is
// over, only when « Défier un ami » has nothing for that victory. Once per installation;
// never over another dialog, never within seven days of the challenge invitation or the
// Google Play review card, and neither of them follows it in the same visit.
const FRIENDS_SHARE_DELAY_MS=600;
// QA sessions keep their own record (qaKey), as « Défier un ami » does.
const friendsShareMemory=createFriendsShareMemory({storage:localStorage,session:sessionStorage,key:qaKey(FRIENDS_SHARE_KEY),sessionKey:qaKey(FRIENDS_SHARE_SESSION_KEY)});
let friendsSharePending=null,friendsShareTimer=null;
function noteFriendsShare(quest){
 friendsSharePending=null;
 if(!quest||socialChallenge||learningReplayActive())return;
 friendsSharePending={questId:quest.id,attemptId:attemptEngine.snapshot()?.attemptId??null,owner:lumenUser?.id??null};
}
function maybeShowFriendsShare(){
 const pending=friendsSharePending;friendsSharePending=null;
 if(!pending)return false;
 const host=document.getElementById('skyReveal');
 if(!celebrated||!host||host.hidden||host.dataset.sync||host.classList.contains('mastery-prelude-playing'))return false;
 if(activeQuest()?.id!==pending.questId||(attemptEngine.snapshot()?.attemptId??null)!==pending.attemptId||(lumenUser?.id??null)!==pending.owner)return false;
 // The account invitation of this victory (shown when leaving the result) comes first.
 if(guestInviteMoment&&guestInviteEligible()&&invitePacing.due())return false;
 if(challengeInvite.open()||challengeInviteBlocked()||document.getElementById('lumenShareDialog')?.open)return false;
 if(!friendsShareDue({memory:friendsShareMemory,completedConstellations:completedConstellationCount(),
  others:[challengeInviteMemory.read().at,storeReviewAskedAt(localStorage,qaKey(STORE_REVIEW_KEY))],now:Date.now()}))return false;
 // Counted before it opens: whatever happens next, never a second automatic display.
 if(!friendsShareMemory.mark())return false;
 return friendsShare.show();
}
function clearFriendsShare(){friendsSharePending=null;clearTimeout(friendsShareTimer);friendsShare.close();playRating.close()}
// « Partager Lumen » opens the native sheet inside the tap (French: the page with a playable
// grid; EN/ES: their discovery page), or the existing dialog with « Copier le lien ».
const friendsShare=createFriendsSharePrompt({document,
 onShare:()=>{void trackInviteClick();void lumenShare.invite(document.getElementById('skyRevealNext'),{link:friendsShareUrlFor})},
 onDecline:()=>document.getElementById('skyRevealNext')?.focus?.({preventScroll:true})});
// #1496: on Android outside the application, « noter » starts with installing it from Play.
const playRating=createFriendsSharePrompt({document,id:'playRating',onShare:()=>{window.open(PLAY_STORE_URL,'_blank','noopener')},
 onDecline:()=>{if(document.getElementById('skyReveal')?.hidden===false)document.getElementById('skyRevealNext')?.focus?.({preventScroll:true})}});
document.getElementById('skyReveal')?.addEventListener('lumen:celebration-end',()=>{
 // #1369: the review request starts here, « Quête suivante » never opens Mon ciel.
 victoryCelebrationOver=true;storeReview?.check();
 clearTimeout(friendsShareTimer);
 // « Défier un ami » keeps its moments: the friends window waits for another victory.
 if(friendsSharePending&&!challengeInvitePending)friendsShareTimer=setTimeout(maybeShowFriendsShare,FRIENDS_SHARE_DELAY_MS);
});
function dismissAccountOffer(){
 const box=document.getElementById("accountOptin");if(!box)return;
 box.hidden=true;
 dailyGuestEmailDay=null;
 accountOfferRevision++;
 trackLumenEvent("account_offer_dismissed",null,{milestone:solvedCount(),source:accountOfferSource,qa:qaActive});
 signupFunnel.step('closed');
 const resume=accountOfferResume;accountOfferResume=null;accountOfferSource='menu';
 try{sessionStorage.removeItem('lumenAuthReturnV1')}catch{}
 resume?.();
}
// #876: direct Google sign-in. Off unless the switch (or this recette device) turns it
// on; then « Continuer avec Google » loads Google's script, at that moment only, and
// shows Google's own button. Google's script missing or unusable: the redirect
// sign-in below takes over. Leaving the dialog drops whatever Google answers later.
const googleDirect=createGoogleDirect({window,document,signInWithToken:(token,nonce)=>signInWithGoogleToken(token,nonce),
 stale:()=>googleDirectStale(),locale:()=>localePreference?.locale||'fr'});
let googleDirectStale=()=>true,googleDirectRun=0;
function resetGoogleDirect(){
 const panel=document.getElementById("accountGoogleDirect"),button=document.getElementById("accountOptinEnable");
 googleDirectRun++;googleDirectStale=()=>true;googleDirect.close(document.getElementById("accountGoogleButton"));
 if(panel)panel.hidden=true;if(button){button.hidden=false;button.disabled=false}
}
async function openGoogleDirect(){
 const panel=document.getElementById("accountGoogleDirect"),host=document.getElementById("accountGoogleButton");
 const status=document.getElementById("accountGoogleStatus"),button=document.getElementById("accountOptinEnable");
 if(!panel||!host||!status||!button||!lumenSupabase)return false;
 accountOfferRevision++;
 const run=++googleDirectRun,client=lumenSupabase,owner=lumenUser?.id||null,milestone=accountOfferMilestone();
 const current=()=>run===googleDirectRun&&lumenSupabase===client&&(lumenUser?.id||null)===owner&&!document.getElementById("accountOptin")?.hidden;
 googleDirectStale=()=>!current();
 const pending=on=>{accountOfferSignInPending=on;try{on?sessionStorage.setItem("lumenAccountOfferSignInPending","1"):sessionStorage.removeItem("lumenAccountOfferSignInPending")}catch(_){}};
 trackLumenEvent("account_offer_accept",null,{milestone,source:"constellation_complete",qa:qaActive});
 button.disabled=true;panel.hidden=false;
 const opened=await googleDirect.open(host,{
  onState:state=>{if(!current())return;
   if(state==="verifying"){pending(true);signupFunnel.request('google')}
   status.textContent=state==="loading"?t('account.googleLoading'):state==="verifying"?t('account.signingIn'):t('account.googleChoose')},
  onResult:result=>{
   if(result.ok){if(current()||lumenUser)status.textContent=t('account.connected');return}
   pending(false);if(!current())return;
   status.textContent=t('account.googleFailed');signupFunnel.step('request_result','signin_failed');
   trackLumenEvent("account_signin_failure",null,{milestone,reason:"google_direct",qa:qaActive});
  }});
 if(opened.ok){if(current())button.hidden=true;return true}
 if(opened.reason==="busy")return true;
 if(!current())return true;
 // Google's script is unavailable here: the redirect sign-in takes over.
 resetGoogleDirect();return false;
}
async function acceptAccountOffer(){if(googleDirectEnabled({search:location.search,localStorage})&&googleDirectSupported(window)&&await openGoogleDirect())return;return acceptAccountOfferByRedirect()}
async function acceptAccountOfferByRedirect(){signupFunnel.request('google');resetGoogleDirect();const box=document.getElementById("accountOptin");if(box)box.hidden=true;accountOfferRevision++;const milestone=accountOfferMilestone();trackLumenEvent("account_offer_accept",null,{milestone,source:"constellation_complete",qa:qaActive});if(!lumenSupabase){trackLumenEvent("account_signin_failure",null,{milestone,reason:"cloud_unavailable",qa:qaActive});return}accountOfferSignInPending=true;try{sessionStorage.setItem("lumenAccountOfferSignInPending","1")}catch(_){}const result=await signIn(new URL("/", location.origin).toString());if(!result.ok){accountOfferSignInPending=false;try{sessionStorage.removeItem("lumenAccountOfferSignInPending")}catch(_){}trackLumenEvent("account_signin_failure",null,{milestone,reason:result.reason||"oauth",qa:qaActive})}}
function openEmailAccountOffer(mode="signup",userSelection=true){
 closeInstallOffers();
 accountOfferRevision++;
 accountEmailMode=mode==="login"?"login":"signup";
 setSignupConfirmation(false);
 const login=accountEmailMode==="login";
 const offer=document.getElementById("accountOptin");if(offer)offer.hidden=false;
 const title=document.getElementById("accountOptinTitle");if(title)title.textContent=login?t('account.returnTitle'):t('account.keepStars');
 const description=document.getElementById("accountOptinDescription");if(description)description.textContent=login?t('account.returnCopy'):accountDiscoveryCopy();
 const later=document.getElementById('accountOptinLater');if(later)later.textContent=t('app.backToGame');
 const password=document.getElementById("accountPassword"),submit=document.getElementById("accountPasswordSubmit");
 if(password){password.autocomplete=login?"current-password":"new-password";password.minLength=login?1:12;}
 if(submit)submit.textContent=login?t('account.signIn'):t('account.create');
 const recover=document.getElementById("accountRecovery");if(recover)recover.hidden=!login;
 const signup=document.getElementById("accountSignupTab"),switcher=document.getElementById("accountAuthSwitch");
 if(signup)signup.setAttribute("aria-pressed",String(!login));
 if(switcher)switcher.setAttribute("aria-pressed",String(login));
 const status=document.getElementById("accountEmailStatus");if(status)status.textContent=accountSignupSubmitting?accountRequestPendingCopy():"";
 const send=document.getElementById("accountEmailSend");if(send)send.hidden=true;
 const otp=document.getElementById("accountOtpStep");if(otp)otp.hidden=true;
 if(userSelection)document.getElementById("accountEmail")?.focus();
 if(userSelection)trackLumenEvent("account_email_selected",null,{milestone:5,source:"quest_5_gate",qa:qaActive});
 if(userSelection)signupFunnel.step(login?'cta_signin':'cta_signup',accountOfferSource);
}
async function submitAccountPassword(){
 if(accountSignupSubmitting||accountSignupConfirmedPending)return;
 const email=document.getElementById("accountEmail")?.value?.trim();
 const password=document.getElementById("accountPassword")?.value;
 const status=document.getElementById("accountEmailStatus"),submit=document.getElementById("accountPasswordSubmit");
 const revision=accountOfferRevision,createUser=accountEmailMode==="signup";
 accountSignupSubmitting=true;if(submit)submit.disabled=true;
 if(status)status.textContent=createUser?t('account.signingUp'):t('account.signingIn');
 accountOfferSignInPending=!createUser;
 try{if(accountOfferSignInPending)sessionStorage.setItem("lumenAccountOfferSignInPending","1")}catch(_){}
 try{
  const guestReceipt=createUser&&dailyGuestEmailDay?dailyGuest.signupReceipt(dailyGuestEmailDay):null;
  const guestSeed=createUser?guestSignupSeed(localStorage):null;
  // #1294: the guest's ranking ticket travels with the signup (see claimGuestRanking).
  const guestTicket=createUser?guestRanking?.signupTicket()??null:null;
  signupFunnel.step('method_email');signupFunnel.request(createUser?'email_signup':'email_signin');
  const result=await emailPasswordAuth(email,password,new URL("/",location.origin).toString(),{createUser,dailyGuest:guestReceipt,guestSeed,guestTicket});
  signupFunnel.step('request_result',signupResultDetail(result,{createUser}));
  if(!result.ok){
   accountOfferSignInPending=false;try{sessionStorage.removeItem("lumenAccountOfferSignInPending")}catch(_){}
   if(status&&revision===accountOfferRevision)status.textContent=result.reason==="email"?t('account.invalidEmail')
    :result.reason==="password"?t('account.signupPassword')
    :result.reason==="signup_rate_limited"?t('account.signupRateLimit')
    :result.reason==="signup_unavailable"?t('account.signupUnavailable')
    :!createUser?t('account.signInFailed')
    :t('account.signupFailed');
   return;
  }
  if(revision!==accountOfferRevision)return;
  if(result.pendingConfirmation)setSignupConfirmation(true);
  else if(status)status.textContent=t('account.connected');
 }catch{
  signupFunnel.step('request_result','unreachable');
  if(status&&revision===accountOfferRevision)status.textContent=t('account.authUnreachable');
 }finally{
  accountSignupSubmitting=false;if(submit)submit.disabled=accountSignupConfirmedPending;
  if(status?.textContent===accountRequestPendingCopy())status.textContent="";
 }
}
document.getElementById("accountSignupBack")?.addEventListener("click",()=>{
 setSignupConfirmation(false);document.getElementById("accountPassword").value="";
 document.getElementById("accountEmail")?.focus();
});
let passwordRecoveryRequestPending=false;
async function recoverAccountPassword(){
 if(passwordRecoveryRequestPending)return;
 const email=document.getElementById("accountEmail")?.value;
 const status=document.getElementById("accountEmailStatus"),button=document.getElementById("accountRecovery");
 passwordRecoveryRequestPending=true;if(button)button.disabled=true;
 if(status)status.textContent="Envoi du lien de récupération…";
 try{
  const result=await requestPasswordRecovery(email);
  // Same wording whether or not the address exists (#820, no enumeration).
  if(status)status.textContent=passwordRecoveryCopy(result);
 }finally{passwordRecoveryRequestPending=false;if(button)button.disabled=false}
}
function passwordRecoveryCopy(result){
 if(result?.ok)return t('account.resetRequested');
 return result?.reason==="email"?t('account.invalidEmail')
  :result?.reason==="rate_limited"?t('account.resetRateLimit')
  :result?.reason==="network"?t('account.requestNetwork')
  :t('account.resetUnconfirmed');
}
// #820: one explicit verdict after an e-mail link, matched to the real session.
let authLinkAction=null;
function showAuthLinkResult(result){
 clearTimeout(authLinkWatchdog);authLinkWatchdog=null;
 const message=authLinkMessage(result,{signedIn:!!lumenUser});
 const box=document.getElementById("authLinkResult");
 trackLumenEvent("auth_link_result",null,{status:result?.status==='verified'?'verified':'error',kind:result?.kind||'unknown',reason:result?.reason||null,signedIn:!!lumenUser,qa:qaActive});
 // A verified recovery link opens the password form only with its real session.
 if(result?.status==='verified'&&result.kind==='recovery'){
  if(lumenUser&&passwordRecoveryPending())openPasswordRecovery();else passwordRecoveryFlow().sessionMissing();
  return;
 }
 if(result?.status==='error'&&passwordRecoveryFlow().state.phase==='verifying')passwordRecoveryFlow().close();
 if(!box)return;
 if(!message){box.hidden=true;return}
 document.getElementById("authLinkResultTitle").textContent=message.title;
 document.getElementById("authLinkResultText").textContent=message.text;
 const action=document.getElementById("authLinkResultAction");action.textContent=message.label;action.hidden=false;
 authLinkAction=message.action;box.hidden=false;action.focus();
}
function completeAuthLinkResult(){
 const box=document.getElementById("authLinkResult");if(box)box.hidden=true;
 const action=authLinkAction;authLinkAction=null;
 if(action==="signin"||action==="recover"){
  openEmailAccountOffer("login");
  if(action==="recover"){const status=document.getElementById("accountEmailStatus");if(status)status.textContent=t('account.recoveryInstructions')}
 }
}
// Bind the two exit actions before asynchronous game startup; both must always close the dialog.
function setupAccountOfferDismiss(){
 const close=document.getElementById("accountOptinClose"),later=document.getElementById("accountOptinLater");
 for(const button of [close,later])if(button)button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();dismissAccountOffer()},{capture:true});
}
setupAccountOfferDismiss();
showPendingAuthLink();
function openAccountFromMenu(){const menu=document.getElementById("mobileAuthPopover");if(menu)menu.hidden=true;openEmailAccountOffer("signup")} 
// #820: dedicated recovery screen. The form is bound to the account whose
// recovery session opened it; success is shown only after Supabase confirmed
// the update, and the page never reloads before the player reads it.
function passwordRecoveryPending(){try{return sessionStorage.getItem('lumenPasswordRecoveryPending')==='1'}catch{return false}}
function clearPasswordRecoveryPending(){try{sessionStorage.removeItem('lumenPasswordRecoveryPending')}catch{}}
function passwordRecoveryFlow(){
 return passwordRecoveryFlowInstance||=createPasswordRecoveryFlow({updatePassword:password=>setAccountPassword(password),currentUser:()=>lumenUser,render:renderPasswordRecovery,t});
}
function renderPasswordRecovery(state,view){
 const box=document.getElementById('passwordRecovery');if(!box)return;
 box.hidden=!view;document.body.classList.toggle('password-recovery-open',!!view);
 if(!view)return;
 document.getElementById('passwordRecoveryTitle').textContent=view.title;
 document.getElementById('passwordRecoveryText').textContent=view.text;
 const form=document.getElementById('passwordRecoveryForm');if(form)form.hidden=!view.form;
 const error=document.getElementById('passwordRecoveryError');if(error){error.textContent=view.error||'';error.hidden=!view.error}
 const save=document.getElementById('passwordRecoverySave');if(save){save.disabled=!!view.busy;save.textContent=view.submitLabel||''}
 for(const id of ['passwordRecoveryNew','passwordRecoveryConfirm','passwordRecoveryLater']){const input=document.getElementById(id);if(input)input.disabled=!!view.busy}
 const account=document.getElementById('passwordRecoveryAccount');if(account)account.value=state.email||'';
 const action=document.getElementById('passwordRecoveryAction');
 if(action){action.hidden=!view.action;action.textContent=view.label||'';if(view.action)action.focus()}
}
function openPasswordRecovery(){
 const before=passwordRecoveryFlow().state.phase;
 passwordRecoveryFlow().open();
 if(before!=='form'&&passwordRecoveryFlow().state.phase==='form')document.getElementById('passwordRecoveryNew')?.focus();
}
async function submitPasswordRecovery(event){
 event?.preventDefault?.();
 const fresh=document.getElementById('passwordRecoveryNew'),confirmation=document.getElementById('passwordRecoveryConfirm');
 const result=await passwordRecoveryFlow().submit(fresh?.value,confirmation?.value);
 if(result.reason==='busy')return;
 trackLumenEvent('password_recovery_result',null,{ok:result.ok,reason:result.ok?null:result.reason,qa:qaActive});
 if(result.ok){if(fresh)fresh.value='';if(confirmation)confirmation.value='';clearPasswordRecoveryPending();return}
 if(result.reason==='mismatch')confirmation?.focus();
 else if(passwordRecoveryFlow().state.phase==='form')fresh?.focus();
}
function completePasswordRecovery(){
 const action=passwordRecoveryView(passwordRecoveryFlow().state)?.action;
 passwordRecoveryFlow().close();clearPasswordRecoveryPending();
 // The recovery hold skipped profile hydration: a reload resumes it normally.
 if(action==='continue'){location.reload();return}
 if(action==='signin'||action==='recover'){
  openEmailAccountOffer('login');
  if(action==='recover'){const status=document.getElementById('accountEmailStatus');if(status)status.textContent='Entre ton adresse, puis touche « Créer ou réinitialiser mon mot de passe ».'}
 }
}
function postponePasswordRecovery(){passwordRecoveryFlow().close();clearPasswordRecoveryPending();location.reload()}
// A link being verified shows a neutral state, never the game or a sign-in form.
function showPendingAuthLink(){
 const recovery=bootBrandedLinkKind==='recovery'||(bootAuthLink?.status==='verified'&&bootAuthLink.kind==='recovery');
 const signup=bootBrandedLinkKind==='signup'||(bootAuthLink?.status==='verified'&&bootAuthLink.kind==='signup');
 if(!recovery&&!signup)return;
 if(recovery)passwordRecoveryFlow().verifying();
 else{
  const box=document.getElementById('authLinkResult'),action=document.getElementById('authLinkResultAction');
  if(box&&action){document.getElementById('authLinkResultTitle').textContent='Vérification de ton adresse…';document.getElementById('authLinkResultText').textContent='Un instant, nous confirmons ton adresse e-mail.';action.hidden=true;box.hidden=false}
 }
 // Never leave the neutral state forever when Auth cannot answer.
 authLinkWatchdog=setTimeout(()=>{
  authLinkWatchdog=null;
  if(recovery&&passwordRecoveryFlow().state.phase==='verifying')passwordRecoveryFlow().unreachable();
  if(signup&&document.getElementById('authLinkResultAction')?.hidden)showAuthLinkResult({status:'error',kind:'signup',reason:'network'});
 },20000);
}
function renderMobileAuthCopy(){
 const status=document.getElementById("mobileAuthStatus"),action=document.getElementById("mobileAuthAction"),icon=document.getElementById("mobileAccount");
 if(!status||!action||!icon)return;
 if(authSessionPending&&lumenSupabase&&!lumenUser){
  status.textContent=t('account.checkingConnection');
  const summary=document.getElementById("accountSyncDiagnosticSummary");if(summary)summary.textContent=status.textContent;
  action.textContent=t('account.checking');action.disabled=true;action.title="";
  icon.dataset.state="pending";icon.setAttribute("aria-label",t('mySpace.title')+" · "+t('account.connectionLabel'));
  return;
 }
 const signedIn=Boolean(lumenUser);
 const recovering=signedIn&&passwordRecoveryPending();
 const pendingNotice=canonicalOutboxNotice==="attention"?t('sync.localKept'):canonicalOutboxNotice==="auth"?t('sync.renewSession'):canonicalOutboxNotice==="pending"?t('sync.victoryPending'):canonicalOutboxNotice==="checking"?t('sync.checkingPending'):canonicalOutboxNotice==="storage"?t('sync.storageUnavailable'):null;
 const domainState=gameplaySyncState();
 const syncMessage=(pendingNotice&&cloudProfileFailure?pendingNotice+" · "+cloudReconciliationMessage(cloudProfileFailure):pendingNotice)||(domainState.wallet==='review'&&domainState.confirmedReplayIds.length?t('sync.reviewHistory'):cloudProfileFailure?cloudReconciliationMessage(cloudProfileFailure):navigator.onLine===false?t('sync.accountOffline'):!cloudProfileReady?t('sync.accountSyncing'):cloudProfileBusy||cloudProfileDirty?t('sync.saving'):(lumenNickname?lumenNickname+" \u00b7 ":"")+t('sync.synced'));
 status.textContent=recovering?t('account.passwordChoose'):signedIn?syncMessage:t('account.localProgress');
 const summary=document.getElementById("accountSyncDiagnosticSummary");if(summary)summary.textContent=status.textContent;
 action.textContent=signedIn?t('account.logout'):t('account.chooseSignIn');action.classList.toggle('primary',!signedIn);
 icon.dataset.state=signedIn?(pendingNotice||cloudProfileFailure?"attention":"signed"):"guest";
 icon.setAttribute("aria-label",t('mySpace.title')+" · "+(signedIn?t('account.connectedLabel'):t('account.guestLabel')));
 action.disabled=!signedIn&&!lumenSupabase;
 action.title=action.disabled?t('account.signInUnavailable'):"";
 return pendingNotice;
}
function syncMobileAuthUI(){
 syncAdministrationMenu();
 const status=document.getElementById("mobileAuthStatus"),action=document.getElementById("mobileAuthAction"),icon=document.getElementById("mobileAccount");
 if(!status||!action||!icon)return;
 // The SDK may still be restoring or refreshing the saved session on launch.
 // Do not offer a second sign-in or erase recovery state before it resolves.
 if(authSessionPending&&lumenSupabase&&!lumenUser){
  renderMobileAuthCopy();
  const guest=document.getElementById("guestSaveExplainer");if(guest)guest.hidden=true;
  return;
 }
 const signedIn=Boolean(lumenUser);
 const recovering=signedIn&&sessionStorage.getItem("lumenPasswordRecoveryPending")==="1";
 if(recovering)openPasswordRecovery();
 if(!signedIn){sessionStorage.removeItem("lumenPasswordRecoveryPending");if(["form","saving"].includes(passwordRecoveryFlow().state.phase))passwordRecoveryFlow().sessionMissing()}
 const show=(id,visible)=>{const el=document.getElementById(id);if(el)el.hidden=!visible};
 if(!signedIn){const editor=document.getElementById("accountProfileEditor");if(editor)editor.dataset.open="false"}
 show("editAccountProfile",signedIn);show("mySpaceAccount",signedIn||v2Shell.active());
 // #1085: the recap belongs to an account; another account never sees the previous one's.
 show("mySpaceSevenDays",signedIn);
 if(v2Shell.active()){
  const parent=signedIn?document.querySelector('#mySpaceAccount .my-space-body'):document.getElementById('mobileAuthPopover');
  if(action.parentElement!==parent){
   if(signedIn)parent.append(action);
   else parent.insertBefore(action,document.getElementById('retryAccountSync'));
  }
  show("mySpaceGuestAccount",!signedIn);
  show("mySpaceDeletion",signedIn);
 }
 show("accountProfileEditor",signedIn&&document.getElementById("accountProfileEditor")?.dataset.open==="true");
 show("guestSaveExplainer",!signedIn);
 const pendingNotice=renderMobileAuthCopy();
 show("retryAccountSync",signedIn&&(!!cloudProfileFailure||!!pendingNotice));
 updateAccountSwitchHold();
}
// #789: only expose the board while its owner is known. The early shell hold
// survives Auth startup and reloads during a pending account switch (#711).
const ACCOUNT_SWITCH_HOLD_KEY='lumenAccountSwitchHoldV1';
const bootProfileHold=!document.getElementById('accountSwitchHold').hidden;
// #1365: until Auth answers, a device whose cache belongs to an account (its owner is
// recorded only by an account's hydration, never by a guest) is that account's: its
// quests beyond the discovery wait as they always did. A guest is never held.
function accountPending(){
 if(qaActive||!authSessionPending||lumenUser)return false;
 try{return !!localStorage.getItem('lumenCloudOwnerId')}catch{return false}
}
let profileHoldOwner,profileHoldTimer=null,profileHoldTimedOut=false;
function accountSwitchPending(){
 if(qaActive||cloudProfileReady)return false;
 try{
  if(sessionStorage.getItem('lumenPasswordRecoveryPending')==='1')return false;
  if(lumenUser){
   const offline=navigator.onLine===false;
   const sameOwner=localStorage.getItem('lumenCloudOwnerId')===lumenUser.id;
   return !(sameOwner&&(!offline||isVerifiedOfflineOwner(localStorage,lumenUser.id,{offline}))&&hasLocalProfile());
  }
  return (bootProfileHold&&(authSessionPending||!!cloudProfileFailure))||sessionStorage.getItem(ACCOUNT_SWITCH_HOLD_KEY)==='1';
 }catch{return !!lumenUser||bootProfileHold&&(authSessionPending||!!cloudProfileFailure)}
}
// #711: after an explicit sign-out, show a neutral screen instead of the last
// account's progress (still stored on the device, never erased). A session that
// merely expired, offline play and first-time guests are unaffected.
const SIGNED_OUT_NEUTRAL_KEY='lumenSignedOutNeutralV1';
async function signOutExplicitly(){
 const leaving=lumenUser?.id??null;
 const result=await signOut();
 // #1416: the « Déjà lues » history of this account does not stay on the device.
 if(result?.ok!==false)forgetNotificationHistory(localStorage,leaving);
 if(result?.ok!==false){try{localStorage.setItem(SIGNED_OUT_NEUTRAL_KEY,'1');sessionStorage.removeItem(ACCOUNT_SWITCH_HOLD_KEY)}catch{}}
 updateAuthUI();return result;
}
function updateSignedOutScreen(){
 const screen=document.getElementById('signedOutScreen');if(!screen)return;
 let flagged=false;
 try{if(lumenUser)localStorage.removeItem(SIGNED_OUT_NEUTRAL_KEY);flagged=localStorage.getItem(SIGNED_OUT_NEUTRAL_KEY)==='1'}catch{}
 const show=flagged&&!lumenUser&&!authSessionPending&&!qaActive;
 screen.hidden=!show;document.body.classList.toggle('signed-out-neutral',show);
}
function updateAccountSwitchHold(){
 refreshAdventureOffer?.('mastery');
 updateSignedOutScreen();
 const hold=document.getElementById('accountSwitchHold');if(!hold)return;
 const pending=accountSwitchPending();
 hold.hidden=!pending;document.body.classList.toggle('account-switch-hold',pending);
 try{if(pending&&lumenUser)sessionStorage.setItem(ACCOUNT_SWITCH_HOLD_KEY,'1');else if(!pending&&lumenUser)sessionStorage.removeItem(ACCOUNT_SWITCH_HOLD_KEY)}catch{}
 const owner=lumenUser?.id??null;
 if(!pending||profileHoldOwner!==owner){
  clearTimeout(profileHoldTimer);profileHoldTimer=null;profileHoldTimedOut=false;profileHoldOwner=owner;
  document.getElementById('accountSwitchHoldReport').hidden=true;
  document.getElementById('accountSwitchHoldReportText').value='';
 }
 if(!pending)return;
 if(profileHoldTimer===null&&!profileHoldTimedOut)profileHoldTimer=setTimeout(()=>{
  profileHoldTimer=null;
  if(!accountSwitchPending()||profileHoldOwner!==(lumenUser?.id??null))return;
  profileHoldTimedOut=true;
  recordCloudDiagnostic('profile_hold_timeout',{signedIn:!!lumenUser,sessionPending:authSessionPending});
  updateAccountSwitchHold();
 },15000);
 const offline=navigator.onLine===false,failed=!!cloudProfileFailure||profileHoldTimedOut;
 const walletReview=cloudProfileFailure?.reason==='partial_reconciliation'&&cloudProfileFailure.domain==='wallet';
 document.getElementById('accountSwitchHoldTitle').textContent=offline?t('sync.offlineTitle'):walletReview?t('sync.historyTitle'):failed?t('sync.unavailableTitle'):t('account.syncLoading');
 document.getElementById('accountSwitchHoldText').textContent=offline
  ?t('sync.offlineRestore')
  :walletReview?t('sync.historyCopy')
  :failed?t('sync.unavailableCopy')
  :t('account.syncRestore');
 document.getElementById('accountSwitchHoldRetry').hidden=!(failed||offline);
 // #1187: no sign-out on the loading screen; it stays the way out of a real failure.
 document.getElementById('accountSwitchHoldSignout').hidden=!(failed||offline);
 document.getElementById('accountSwitchHoldDiagnostic').hidden=!(failed||offline);
}

function hasInternalCapability(name){return lumenCapabilities.some(x=>(typeof x==="string"?x:x?.capability)===name)}
// Administrative catalogue access is transient: never persist it as a purchase or player entitlement.
// #1175: Chapter II is part of LUMEN Premium. The server decides who is Premium
// (commerce state); nothing is granted from a local claim alone.
// A QA scenario may simulate Premium, for an administrator only and on this device only.
function qaPremiumSimulated(){return qaActive&&qaScenarioPremium(qaScenario)&&hasInternalCapability("analytics_cockpit")}
function premiumHeld(){try{return qaPremiumSimulated()||!!lumenUser&&!qaActive&&!!(commerce.state.premium||commerce.state.preview)}catch{return false}}
function adventureAccessEntitlements(){
 if(!lumenUser||qaActive||!(hasInternalCapability("all_adventures_access")))return withPremiumPacks(lumenEntitlements,premiumHeld());
 return [...new Set([...lumenEntitlements,...CONTENT_PACKS.map(pack=>pack.id)])];
}
function adventureEntitlementsState(){return qaActive||!lumenUser?'ready':lumenEntitlementsState==='idle'?'loading':lumenEntitlementsState}
function syncAdministrationMenu(){
 const entry=document.getElementById("administrationEntry");
 const panel=document.getElementById("administrationPanel");
 const toggle=document.getElementById("administrationToggle");
 const qaTools=document.getElementById("qaAccountTools");
 const authorized=hasInternalCapability("analytics_cockpit");
 // The standard account menu is identical for all players; only authorized
 // accounts get the Administration submenu. QA retains its exit controls.
 const visible=qaActive||authorized;
 if(entry)entry.hidden=!visible;
 if(qaTools)qaTools.hidden=!(qaActive||authorized);
 // Prepared QA scenarios are offered to administrators only.
 for(const button of document.querySelectorAll("[data-qa-scenario]"))button.hidden=!authorized;
 const chapterScenarios=document.getElementById("qaChapterScenarios");
 if(chapterScenarios)chapterScenarios.hidden=!authorized;
 if(!visible&&panel)panel.hidden=true;
 if(toggle)toggle.setAttribute("aria-expanded",String(visible&&!!panel&&!panel.hidden));
}
function updateAdminTools(){
 syncAdministrationMenu();
 const box=document.getElementById("adminTools"),cockpit=document.getElementById("adminCockpitOpen"),qaTools=document.getElementById("qaAccountTools");
 if(!box)return;
 const analytics=hasInternalCapability("analytics_cockpit");
 box.hidden=!(analytics||qaActive);
 if(qaTools)qaTools.hidden=!(analytics||qaActive);
 // #708: Analytics is the single administration. For an administrator the test
 // tools live in Support (same element and handlers); a QA profile without the
 // capability keeps them in the menu so it can always return to the real profile.
 const supportTools=document.getElementById("analyticsSupportTools"),toolsHome=analytics&&supportTools?supportTools:box;
 if(qaTools&&toolsHome?.append&&qaTools.parentElement!==toolsHome)toolsHome.append(qaTools);
 if(cockpit)cockpit.hidden=!analytics;
 const desktopCockpit=document.getElementById("adminDesktopCockpit");
 if(desktopCockpit)desktopCockpit.hidden=!analytics;
 const adminModal=document.getElementById('adminCockpit');
 if(!analytics||(adminModal?.cockpitOwner&&adminModal.cockpitOwner!==lumenUser?.id)){
  adminAnalytics?.close({write:false});
  for(const id of ['adminDiagnosticIncidents','adminPlayers','adminSupportLookup','adminTimeline','adminAccounts','adminCockpitKpis','adminDailyChart','adminRetention','adminFunnel','adminFriction','adminAlerts','adminFeedbacks','analyticsOverview','analyticsJourneys','analyticsTechnical','analyticsEngagement','analyticsScreens','analyticsPush','analyticsVersions','analyticsCriticalIncidents','analyticsHealthCockpit'])document.getElementById(id)?.replaceChildren();
  const timeline=document.getElementById('adminTimeline');if(timeline){timeline.cockpitRequest=null;timeline.cockpitPlayer=null}
  const modal=document.getElementById('adminCockpit');if(modal){modal.hidden=true;modal.cockpitOwner=null}
 }
 adminAnalytics?.syncAccess();
}
function cloudReconciliationMessage(failure){
 if(failure?.reason==='partial_reconciliation'){
  if(failure.detail==='storage_quota')return t('sync.reconcileQuota');
  if(['storage_unavailable','storage_failed','backup_unverified','local_install_unverified'].includes(failure.detail))return t('sync.reconcileLocal');
  if(failure.domain==='wallet')return t('sync.reconcileHistory');
  if(failure.detail==='canonical_reward_conflict')return t('sync.reconcileRewards');
  return t('sync.reconcileLocalKept');
 }
 return t('sync.reconcile');
}
function renderAuthUserCopy(node=document.getElementById('authUser')){
 if(node)node.textContent=lumenUser?(lumenNickname||(cloudProfileReady&&!cloudProfileDirty&&!cloudProfileFailure&&!canonicalOutboxNotice?t('sync.synced'):t('sync.pending'))):t('account.localProgress');
}
let uxEntryReady=false,uxChangeQueued=false,v2Arrived=false,v2Sky=null,v2Rankings=null;
// #1294: the places of « Mon ciel » come from whichever session ranks the player (guest too).
const v2AdventurePosition=createAdventurePosition({
 rpc:(name,args)=>rankingContext().client.rpc(name,args),
 owner:()=>{const c=rankingContext();return c.qa?null:c.owner},
 enabled:()=>v2Shell.active()
});
// #1315: the personal place on one constellation, from the same bounded summary read.
const v2ConstellationPosition=createAdventurePosition({
 kind:'constellation',
 rpc:(name,args)=>rankingContext().client.rpc(name,args),
 owner:()=>{const c=rankingContext();return c.qa?null:c.owner},
 enabled:()=>v2Shell.active()
});
// #1417: the personal place on one chapter, read on demand from the same summary RPC.
const v2ChapterPosition=createAdventurePosition({
 kind:'chapter',
 rpc:(name,args)=>rankingContext().client.rpc(name,args),
 owner:()=>{const c=rankingContext();return c.qa?null:c.owner},
 enabled:()=>v2Shell.active()
});
// Public default (#1109) or private Lab: the exact same V2 chrome. Application
// never rebuilds the board or a save. Defer a mode change until a safe entry;
// a dedicated challenge may finish in its original interface.
// #1115 lot 7: the V2 shell calls the social hub directly from its first render,
// so the hub variable exists (null until set up) before the shell.
let socialHub=null;
// #1078: screens opened by the signed-in account, counted per day (created with the commerce journal).
let screenJournal=null;
const v2Shell=createV2Shell({document,t,onRankings:()=>openV2Rankings(),
 onState:state=>{
  if(!lumenUser)guestJourney.view(screenFor(state,{competitionMode:v2Rankings&&!v2Rankings.root.hidden?v2Rankings.state().mode:null,
   accountOpen:isV2Visible(document.getElementById('mobileAuthPopover'))}));
  if(!screenJournal)return;
  screenJournal.use(commerceSignedIn()?lumenUser.id:null);
  screenJournal.view(screenFor(state,{competitionMode:v2Rankings&&!v2Rankings.root.hidden?v2Rankings.state().mode:null,
   accountOpen:isV2Visible(document.getElementById('mobileAuthPopover'))}));
 },
 // #1115 lot 7: functions instead of hidden V1 buttons.
 onSupport:origin=>openBetaFeedback({surface:'menu',origin}),
 soundSetting:{toggle:()=>toggleSound(),enabled:()=>soundOn()},social:{open:()=>socialHub?.open(),close:()=>socialHub?.close(),total:()=>socialHub?.total()},
 onOpenSky:()=>openJourneyMap(true),onCloseMap:()=>closeMapOverlay(),dailyState:()=>dailyEntry,
 // Final V2 navigation opens the existing normal board directly.
 onTab:tab=>{
  if(tab==='rankings')v2Hints?.dismiss('daily');
  if(tab==='play')leaveSkyGuideForPlay();
  // #1241: leaving Mon ciel ends the visit in which its help was closed.
  if(tab!=='sky')skyGuideClosedThisVisit=false;
  // #1303: and the guidance of « Compléter mon ciel »; its filter stays as it is.
  if(tab!=='sky')v2Sky?.endCompletion();
  if(questReview){closeQuestReview();hideSuccess()}
  else if(isV2StableReveal(document.getElementById('skyReveal'))){closeUnifiedSkyReveal();hideSuccess()}
  document.getElementById('dailyResultModal').hidden=true;
  v2PlayHome?.show(false);
  if(tab!=='play')pauseGameClock();
  if(socialChallenge?.daily&&tab!=='rankings')suspendV2Daily();
  // Once the tab is shown (its screens are closed just after this call).
  if(tab==='play')queueMicrotask(leaveSolvedBoard);
 },
 getHeading:()=>{
  if(isV2Visible(document.getElementById('skyReveal'))&&document.getElementById('skyReveal').classList.contains('quest-review')){
   const back=document.getElementById('skyRevealSky');return {label:back.textContent,back:()=>back.click()};
  }
  if(isV2Visible(document.getElementById('socialHub')))return {label:t('v2.navSocial')};
  if(!document.getElementById('mapModal').hidden)return {label:t('sky.title')};
  if(socialChallenge?.daily)return {label:t(socialChallenge.training?'v2.compTraining':'daily.title')};
  const q=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
  if(!q)return {label:t('v2.navPlay')};
  const view=readQuestView(q,lumenProgress,(q?canonicalConstellationQuests(q.constellationId):[]),CONTENT_CONSTELLATIONS);
  const name=localePreference?.locale&&localePreference.locale!=='fr'?constellationDisplayName(view.constellationId,t,view.constellationName):view.constellationName;
  return {label:name+' · '+t('v2.playQuestOf',{position:view.position,total:view.total})};
 },
 // #1101: the bell counts the active notifications (declared later in this module).
 notificationCount:()=>{try{socialNotifications.syncOwner();return ['ready','stale'].includes(socialNotifications.status())?socialNotifications.activeCount():null}catch{return null}},
 canRememberTab:()=>!socialChallenge&&!firstWelcome?.active});
const v2Play=createV2Play({document,t,
 // Jouer V2: « Constellation · Quête x/y » from the quest view (the Défi du jour keeps its name).
 getHeading:()=>{
  if(socialChallenge?.daily)return {title:t('daily.title'),kicker:t(socialChallenge.training?'v2.compTraining':'v2.compOfficial'),daily:true,date:dailyDate(socialChallenge.day),...dailySkinOf(socialChallenge.day)};
  if(socialChallenge)return null;
  const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);if(!quest)return null;
  const view=readQuestView(quest,lumenProgress,(quest?canonicalConstellationQuests(quest.constellationId):[]),CONTENT_CONSTELLATIONS);
  const name=localePreference?.locale&&localePreference.locale!=='fr'?constellationDisplayName(view.constellationId,t,view.constellationName):view.constellationName;
  return {constellation:name,position:view.position,total:view.total};
 }});
installV2Dismiss({document,active:()=>v2Shell.active()});
// #1081 / #1101 §8: Compétition reuses the official boards, catalogue and daily actions.
function ensureV2Competition(){
 if(v2Rankings)return v2Rankings;
 const model=()=>mapCatalogueOverride||playerMapModel();
 v2Rankings=createV2Competition({document,t,getContext:rankingContext,
  guestInvite:()=>!lumenUser&&!qaActive&&!authSessionPending?renderDailyGuestInvite:null,nicknameInvite,
  weekSeen:{read:()=>{try{return localStorage.getItem(qaKey('lumenWeekRankingSeenV1'))==='1'}catch{return true}},write:()=>{try{localStorage.setItem(qaKey('lumenWeekRankingSeenV1'),'1')}catch{}}},
  getPacks:()=>(model().skies||[]).flatMap(sky=>sky.packs||[]),getPackId:()=>skySelection(model(),{},currentQuestPosition()).adventure?.id,
  adventureName:pack=>adventureDisplayName(pack,t),getToday:()=>dailyQuestToday,
  loadToday:()=>discoverDailyToday(lumenUser?.id),header:()=>v2Shell.header(),
  loadDaily:day=>dailyClient.board(day),loadWeek:day=>dailyClient.week(day),loadPage:args=>readCompetitionPage(args),loadCompanions:args=>readRankingCompanions(args),
  questsOf:pack=>canonicalPackQuests(pack.id),
  canReplay:q=>questIsCompleted(lumenProgress,q.id)&&reviewQuestAvailable(q)&&!liveAbandonableAttempt(),
  formatDuration,locale:()=>dailyLocale(),onPlay:(training,day)=>void openV2Daily(training,day),
  onCatchup:day=>void openV2Daily(false,day,true),onPremium:()=>openPremiumOffer('premium_feature'),
  onBack:()=>v2Shell.go.sky(),
  onReplay:q=>{v2Rankings.close();if(q.legacyIndex===null)startCanonicalQuest(q);else startReplay(q.legacyIndex)},onChange:()=>v2Shell.render(),
  onClose:()=>{for(const id of ['dailyWeekModal','dailyResultModal'])document.getElementById(id).hidden=true;if(questReview?.competitionReturn){closeQuestReview();hideSuccess()}}
 });return v2Rankings;
}
function openV2Rankings(){return ensureV2Competition().open({preserve:!!socialChallenge?.daily&&socialChallenge.training})}
async function readCompetitionPage(args){
 const {owner,client}=rankingContext();if(!owner||!client)throw Error('account_required');
 const {data,error}=await client.rpc('lumen_competition_ranking',args);
 const now=rankingContext();if(error||now.owner!==owner||now.client!==client)throw Error('ranking_unavailable');return data;
}
// #1545: the virtual companions of a list, read apart from the ranking; [] on any failure.
async function readRankingCompanions(args){
 const {owner,client}=rankingContext();if(!owner||!client)return [];
 const list=await readCompanions((name,parameters)=>client.rpc(name,parameters),args),now=rankingContext();
 return now.owner===owner&&now.client===client?list:[];
}
const competitionLists=new WeakMap();
function mountCompetitionList(target,args,initial=null){
 if(!v2Shell.active()||!target)return;
 competitionLists.get(target)?.clear();
 const view=createCompetitionRanking({document,t,owner:()=>lumenUser?.id,listOnly:true,quest:args.p_kind==='quest'?{id:args.p_id,gridRevision:args.p_grid_revision}:null,loadCompanions:()=>readRankingCompanions(args),value:row=>args.p_kind==='week'?t('daily.weekPoints',{count:row.points}):formatDuration(row.score),loadPage:(offset,limit)=>initial&&offset===3?Promise.resolve({...initial,rows:initial.rows.filter(r=>r.position>3)}):readCompetitionPage({...args,p_offset:offset,p_limit:limit}),onPage:data=>{if(competitionLists.get(target)!==view)return;if(args.p_kind==='daily'){const podium=target.querySelector(':scope > .lumen-podium');if(podium)podium.replaceWith(createPodium(document,data.top,{value:row=>formatDuration(row.score),t,label:t('ranking.top')}));const count=target.querySelector('.daily-board-count');if(count)count.textContent=t(args.p_scope==='friends'?'daily.friendsCount':'daily.participantCount',{count:data.participants})}for(const card of target.querySelectorAll('.lumen-my-position,.ranking-personal.ranking-mine'))card.hidden=data.rows.some(r=>r.mine)}});
 competitionLists.set(target,view);target.append(view.root);void view.load();
}
// Jouer V2 home (option B): Défi du jour first, then the current quest. No request:
// the daily state is the memoized read plus local played/started marks; the rank is
// the last one shown on this device for that day and account, never estimated.
const DAILY_STARTED_KEY='lumenDailyStartedV1',DAILY_RANK_KEY='lumenDailyRankV1';
function dailyMark(key,day,owner){try{const v=JSON.parse(localStorage.getItem(key)||'null');return v?.day===day&&v?.owner===(owner||'guest')?v:null}catch{return null}}
function rememberDailyMark(key,day,extra={}){try{if(day)localStorage.setItem(key,JSON.stringify({day,owner:lumenUser?.id||'guest',...extra}))}catch{}}
function v2GameInProgress(){return !!(socialChallenge||attemptEngine.snapshot()?.state==='RUNNING'&&liveAbandonableAttempt())}
function v2PlayHomeState(){
 const today=dailyQuestToday,owner=lumenUser?.id;let daily=null;
 if(today?.enabled&&!socialChallenge&&!qaActive){
  const state=dailyChipState(today.day,owner)==='done'?'done':dailyMark(DAILY_STARTED_KEY,today.day,owner)?'started':'open';
  daily={state,rank:state==='done'?dailyMark(DAILY_RANK_KEY,today.day,owner)?.rank:null,week:!!lumenUser};
 }
 let quest=null;
 try{
  const q=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
  if(q&&!socialChallenge){
   const view=readQuestView(q,lumenProgress,(q?canonicalConstellationQuests(q.constellationId):[]),CONTENT_CONSTELLATIONS);
   const name=localePreference?.locale&&localePreference.locale!=='fr'?constellationDisplayName(view.constellationId,t,view.constellationName):view.constellationName;
   quest={title:name,meta:t('v2.homeQuestMeta',{ordinal:view.position,size:q.size??n})};
  }
 }catch{}
 return {daily,quest};
}
function v2PlayHomeHasContent(){const s=v2PlayHomeState();return !!(s.daily||s.quest)}
const v2PlayHome=createV2PlayHome({document,t,getState:v2PlayHomeState,
 // The existing hand-off: intro (start / resume) or, once played, the result and the
 // day's ranking. Nothing is begun from here.
 onDaily:()=>{v2PlayHome.show(false);trackDaily('chip_opened');if(v2PlayHomeState().daily?.state==='done')void showDailyResultReadOnly();else handOffDaily()},
 // The existing weekly screen, without creating or starting any attempt.
 // #1151: « Ma semaine » consults the week in Défis, the only V2 ranking screen.
 onWeek:()=>openChallengesAt(dailyQuestToday?.day,{weekly:true}),
 onQuest:()=>v2PlayHome.show(false)});
// #1151: Défis is the only V2 interface to consult a day or a week (Général / Mes amis).
// It never starts an attempt; closing it returns where the player was.
function openChallengesAt(day=null,{weekly=false}={}){
 for(const id of ['dailyResultModal','dailyWeekModal'])document.getElementById(id).hidden=true;
 return ensureV2Competition().open({day:weekly?null:day,week:weekly?day:null,origin:document.activeElement});
}
async function showDailyResultReadOnly(){const owner=lumenUser?.id,day=dailyQuestToday?.day;if(!day)return;if(v2Shell.active()){openChallengesAt(day);return}try{const board=await dailyClient.board(day);if(lumenUser?.id!==owner)return;if(['completed','abandoned'].includes(board?.my_run?.status)){showDailyResult({run:board.my_run,board});return}}catch{}ensureV2Competition().open()}
// Tab-local presentation hint only: never grant V2 or store a board/clock.
const V2_ATTEMPT_VIEW='lumenV2AttemptViewV1';
// #1109: marker as found at load, before this document records its own view: only a
// reload of the same tab keeps showing its paused grid instead of Mon ciel.
const bootAttemptView=(()=>{try{return sessionStorage.getItem(V2_ATTEMPT_VIEW)}catch{return null}})();
let hintedAttemptView;
function attemptViewKey(attempt){
 return JSON.stringify([lumenUser?.id??null,attempt.questId,attempt.attemptId]);
}
function rememberV2AttemptView(attempt){
 if(!attempt||!v2Shell.active()||socialChallenge||authSessionPending||accountSwitchPending())return;
 const key=attemptViewKey(attempt);
 if(hintedAttemptView===key)return;
 hintedAttemptView=key;
 try{sessionStorage.setItem(V2_ATTEMPT_VIEW,key)}catch{}
}
// #1115 lot 4: V2 is the only interface; its chrome is on screen from boot. Only its
// one-time arrival (Mon ciel when idle, D6) waits until a restored account is shown.
function queueUxVariant(){
 // toggle(…,true) leaves an existing class untouched: no mutation for the observers.
 document.getElementById('accountSwitchHold').classList.toggle('opening-v2',true);
 if(!uxEntryReady)return;
 rememberV2AttemptView(liveAbandonableAttempt());
 if(uxChangeQueued||v2Arrived)return;
 uxChangeQueued=true;queueMicrotask(()=>{
  uxChangeQueued=false;
  if(!v2Arrived&&!accountSwitchPending())arriveV2();
 });
}
function arriveV2(){
 if(v2Arrived)return;
 v2Arrived=true;
 v2Sky?.reset();
 const overlay=['pwaWelcome','skyReveal','successOverlay','tutorialOverlay','endgameOverlay','socialHub','groupRankingModal'].some(id=>isV2Visible(document.getElementById(id)));
 // D6: Mon ciel is the arrival screen. A restored run is always paused (attempt engine),
 // so it stays exactly as it was and resumes from Mon ciel or Jouer; a running run, a
 // dated challenge or the same tab reloading its own paused view keep the board.
 const live=liveAbandonableAttempt(),keepBoard=!!live&&(live.state!==ATTEMPT_STATES.PAUSED||bootAttemptView===attemptViewKey(live));
 if(!socialChallenge&&!keepBoard&&!firstWelcome?.active&&!overlay&&document.getElementById('mapModal')?.hidden)openJourneyMap(true);
 delete document.documentElement.dataset.v2Boot;
}
function updateAuthUI(){
 queueUxVariant();

 const purchaseNotice=document.getElementById('purchaseStatus');
 if(purchaseNotice?.dataset?.purchaseOwner&&purchaseNotice.dataset.purchaseOwner!==lumenUser?.id)showPurchaseStatus('');

 if(syncPresentationOwner!==(lumenUser?.id??null)){
  syncPresentationOwner=lumenUser?.id??null;pendingNavigationEntries=[];syncPresentation.reset();
  if(pendingVictoryView){pendingVictoryView=null;hideSuccess();if(pendingRevealOpen())closeUnifiedSkyReveal()}
 }
 const authWasPending=authSessionPending;
 authSessionPending=false;
 if(lumenUser)void sendAcquisition().catch(()=>{});
 if(lumenUser)void claimGuestRanking();else if(authWasPending&&!qaActive)void recoverGuestWins();
 if(authWasPending&&!lumenUser&&!qaActive&&!celebrated&&!socialChallenge)maybeShowAutonomy();
 // #828: a valid grid completed while the account was restoring is validated now.
 if(authWasPending&&!celebrated&&!pendingVictoryView&&!socialChallenge&&guardiansCompleteAndValid())queueMicrotask(()=>{if(!celebrated&&!pendingVictoryView&&guardiansCompleteAndValid())render()});
 const initialControls=document.getElementById("authSessionControls");if(initialControls)initialControls.hidden=false;
 const wasOfferPending=accountOfferSignInPending||(()=>{try{return sessionStorage.getItem("lumenAccountOfferSignInPending")==="1"}catch(_){return false}})();
 const u=document.getElementById("authUser"),login=document.getElementById("authLogin"),logout=document.getElementById("authLogout");
 if(!u||!login||!logout)return;
 if(lumenUser){
   renderAuthUserCopy(u);
   login.hidden=true; logout.hidden=false;
 }else{
   renderAuthUserCopy(u);
   login.hidden=false; logout.hidden=true;
 }
 if(!lumenUser){showMandatoryNickname(false);showErasedAccountNotice(false)}
 refreshOnboardingPreferenceOwner();syncMobileAuthUI();updateAdminTools();
 if(document.getElementById('mapModal')?.hidden===false&&document.getElementById('playReviewStatus')?.hidden===false&&
    !playReviewNavigation.available())renderMap();
 if(lumenUser&&wasOfferPending){accountOfferSignInPending=false;try{sessionStorage.removeItem("lumenAccountOfferSignInPending")}catch(_){}trackLumenEvent("account_signin_success",null,{source:"account_offer",qa:qaActive});const box=document.getElementById("accountOptin");if(box)box.hidden=true}
 // #1365: signed in from an invitation, the game goes on where it was; #1355: from Défis,
 // back to the day's challenge (also after a Google redirect, same tab).
 if(lumenUser&&!qaActive){
  const back=consumeAuthReturn();
  if(document.getElementById("accountOptin")?.hidden)accountOfferSource='menu';
  if(accountOfferResume&&document.getElementById("accountOptin")?.hidden){const resume=accountOfferResume;accountOfferResume=null;resume()}
  else if(back==='daily')queueMicrotask(()=>openV2Rankings());
 }
}
function setupQaMode(){
 if(!qaActive)return;
 document.body.classList.add("qa-mode");
 const banner=document.getElementById("qaBanner"),exit=document.getElementById("qaExit");
 if(banner)banner.hidden=false;
 if(exit)exit.onclick=()=>{
   const url=new URL(location.href);url.searchParams.delete("qa");location.href=url.pathname+url.search+url.hash;
 };
}
function setupGameLocaleSetting(){
 if(!localePreference)return;
 const select=document.getElementById("gameLocaleMode");
 for(const {code,nativeName} of localePreference.options){
  const option=document.createElement("option");
  option.value=code;option.lang=code;option.textContent=nativeName;select.append(option);
 }
 select.value=localePreference.mode;
 if(select.selectedIndex<0)select.value="";
 document.getElementById("gameLocaleSetting").hidden=false;
 select.addEventListener("change",()=>{
  if(!localePreference.setMode(select.value))return;
  refreshLocalePresentation();
  void flushLocaleChoice();
 });
 window.addEventListener('online',()=>void flushLocaleChoice());
}
function updateLocaleAccount(event){
 if(!localePreference?.setAccount||qaActive)return;
 const before=localePreference.locale;
 localePreference.setAccount(lumenUser);
 const select=document.getElementById('gameLocaleMode');
 select.value=localePreference.mode;
 if(select.selectedIndex<0)select.value="";
 if(before!==localePreference.locale)refreshLocalePresentation();
 if(event!=='USER_UPDATED')setTimeout(()=>void flushLocaleChoice(),0);
}
// #1021: a session restored from storage carries the account data of its last token, so
// a language chosen on another device (Pixel → PC) would wait for the next token renewal.
// One fresh account read per launch applies it; a newer local choice still wins (at).
async function refreshAccountLocale(){
 const user=lumenUser,client=lumenSupabase;
 if(!user||qaActive||!localePreference?.setAccount||!client?.auth?.getUser||navigator.onLine===false)return;
 try{
  const {data,error}=await client.auth.getUser();
  if(error||data?.user?.id!==user.id||lumenUser?.id!==user.id||client!==lumenSupabase)return;
  const before=localePreference.locale;
  localePreference.setAccount(data.user);
  const select=document.getElementById('gameLocaleMode');
  if(select){select.value=localePreference.mode;if(select.selectedIndex<0)select.value=""}
  if(before!==localePreference.locale)refreshLocalePresentation();
 }catch{}
}
async function flushLocaleChoice(){
 if(qaActive||authSessionPending||networkUnavailable||navigator.onLine===false||localeWrite)return;
 const user=lumenUser,client=lumenSupabase,choice=localePreference?.pendingFor?.(user?.id);
 if(!choice||!client?.auth?.updateUser)return;
 const write={owner:user.id,choice};localeWrite=write;
 try{
  const {data,error}=await client.auth.updateUser({data:{[ACCOUNT_LOCALE_FIELD]:choice}});
  if(!error&&data?.user?.id===user.id&&lumenUser?.id===user.id&&client===lumenSupabase){
   localePreference.acknowledge(user.id,choice);
  }
 }catch{
  // Pending choices remain local until the next sign-in or return of network.
 }finally{
  if(localeWrite===write)localeWrite=null;
  const pending=localePreference.pendingFor(lumenUser?.id);
  if(pending&&pending!==choice)void flushLocaleChoice();
 }
}
function refreshLocalePresentation(){
  translate=localePreference.translator().t;
  dailyPushSettings?.refreshDevice();
  translateGameCopy();
  renderAuthUserCopy();renderMobileAuthCopy();betaFeedback?.refresh();
  updateHintButton();updateVerifyButton();
  if(!document.getElementById("hintCard")?.hidden)renderCurrentHint?.();
  if(!document.getElementById("guidedCard").hidden)renderGuidedConflictCopy();
  const syncStatus=document.getElementById('cloudSyncStatus');
  if(syncStatus&&!syncStatus.hidden)renderSyncStatus({...syncPresentation.snapshot(),alert:syncStatus.getAttribute('role')==='alert'},{announce:false});
  // #1023: the V2 screen already shown (Mon ciel, Défis) follows the new language at
  // once, keeping its adventure, detail and tab; no detour through another tab.
  if(v2Sky&&!v2Sky.root.hidden)v2Sky.render();
  v2Rankings?.refresh();
  if(v2Shell.active())v2Shell.render();
  if(!state)return;
  renderCampaignBoardCopy();updateBadgeQualificationStatus();
  if(document.getElementById('successOverlay').classList.contains('show')&&!document.getElementById('successAchievement').hidden)renderSuccessAchievement();
  updateAttemptUI();updateLiveReward();renderDailyBanner();
  if(verifyPending)document.getElementById("verifyCopy").textContent=verificationErrorCopy(verifyPending);
  if(!document.getElementById("scriptedLearn").hidden){
   coachLayout=null;
   renderLearningCopy(scriptedLearningActive()?currentLearningStep():null);
  }
}
function setupRulesHelp(){
 const open=document.getElementById("tutorialHelp"),modal=document.getElementById("rulesModal"),close=document.getElementById("closeRulesModal"),replay=document.getElementById("replayLearning");
 if(!open||!modal||!close)return;
 // #959: help lives in Mon espace, which closes on open: focus returns to its button.
 const hide=(restoreFocus=true)=>{modal.hidden=true;if(restoreFocus)(open.closest('[hidden]')?document.getElementById('mobileAccount'):open)?.focus()};
 // #881 Lot 1: help stays readable during a challenge, but learning replays would
 // swap the challenged grid and restart its clock, so they are not offered there.
 open.onclick=()=>{for(const id of ['replayLearning','replayIntroduction','replaySkyWelcome']){const control=document.getElementById(id);if(control)control.hidden=!!socialChallenge}modal.hidden=false;close.focus()};
 close.onclick=()=>hide();
 modal.onclick=e=>{if(e.target===modal)hide()};
 modal.addEventListener("keydown",e=>{if(e.key==="Escape")hide()});
 if(replay)replay.onclick=()=>{hide(false);startLearningReplay()};
 // #1241: the Mon ciel welcome is replayed in place; progress is not touched.
 const skyWelcome=document.getElementById('replaySkyWelcome');
 if(skyWelcome)skyWelcome.onclick=()=>{if(socialChallenge)return;hide(false);if(!replaySkyGuide())open.focus()};
 const story=document.getElementById('replayIntroduction');
 if(story)story.onclick=()=>{
  if(!firstWelcome||socialChallenge)return;
  hide(false);
  try{firstWelcome.replay()}catch{firstWelcome.cancel();open.focus()}
 };
}
setupRulesHelp();
function setupDailyInfo(){
 const btn=document.getElementById("mobileStreak"),pop=document.getElementById("dailyInfoPopover"),auth=document.getElementById("mobileAuthPopover");
 if(!btn||!pop)return;
 btn.onclick=(e)=>{e.stopPropagation();if(auth)auth.hidden=true;pop.hidden=!pop.hidden};
 pop.onclick=(e)=>e.stopPropagation();
 document.addEventListener("click",()=>{if(!pop.hidden)pop.hidden=true});
}
function setupMobileAuth(){
 const menu=document.getElementById("mobileAuthPopover"),account=document.getElementById("mobileAccount"),action=document.getElementById("mobileAuthAction");
 if(!menu||!account||!action)return;
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')queueUxVariant()});
 window.addEventListener('online',queueUxVariant);
 const uxOverlays=new MutationObserver(queueUxVariant);
 for(const id of ['accountSwitchHold','skyReveal','successOverlay','endgameOverlay','accountOptin','abandonConfirm']){
  const overlay=document.getElementById(id);if(overlay)uxOverlays.observe(overlay,{attributes:true,attributeFilter:['hidden','class']});
 }
 account.onclick=(e)=>{e.stopPropagation();const d=document.getElementById("dailyInfoPopover");if(d)d.hidden=true;menu.hidden=!menu.hidden;account.setAttribute("aria-expanded",String(!menu.hidden));if(!menu.hidden){void nativeUpdate?.refresh();if(v2Shell.active())for(const section of menu.querySelectorAll("details.my-space-section[open]"))section.open=false;dailyPushSettings?.accountOpened();socialPushSettings?.accountOpened();void myReports?.check()}};
 menu.onclick=(e)=>{if(e.target.closest("[data-closes-menu]")){menu.hidden=true;account.setAttribute("aria-expanded","false")}e.stopPropagation()};
 // #959: Escape closes Mon espace (after any open tip) and returns focus to its button.
 menu.addEventListener("keydown",e=>{if(e.key!=="Escape"||menu.hidden)return;menu.hidden=true;account.setAttribute("aria-expanded","false");account.focus()});
 setupToggletips(document);setupExclusiveSections(menu);
 setupCredits(document);
 const invite=document.getElementById("inviteLumenFriends");
 // #932: « Partager Lumen » (header, Mon Ciel) and « Inviter des amis » share one
 // path: same message, same destination (#933), same player_invite measure.
 if(invite)invite.onclick=()=>shareLumen(invite);
 const editor=document.getElementById("accountProfileEditor");
 const edit=document.getElementById("editAccountProfile");if(edit)edit.onclick=()=>{if(!lumenUser||!editor)return;editor.dataset.open="true";syncMobileAuthUI();document.getElementById("nicknameInput")?.focus()};
 const closeProfile=document.getElementById("closeAccountProfile");if(closeProfile)closeProfile.onclick=()=>{if(!editor)return;editor.dataset.open="false";syncMobileAuthUI()};
 syncAdministrationMenu();
 const adminToggle=document.getElementById("administrationToggle");
 if(adminToggle)adminToggle.onclick=()=>{
  syncAdministrationMenu();
  const entry=document.getElementById("administrationEntry"),panel=document.getElementById("administrationPanel");
  if(!entry||entry.hidden||!panel)return;
  panel.hidden=!panel.hidden;
  adminToggle.setAttribute("aria-expanded",String(!panel.hidden));
 };
 document.addEventListener("click",()=>{if(!menu.hidden&&!menu.classList.contains("password-recovery")){menu.hidden=true;account.setAttribute("aria-expanded","false")}});
 action.onclick=async()=>{
   menu.hidden=true;
   if(authSessionPending||!lumenSupabase)return;
   if(lumenUser){await signOutExplicitly();return}
   openEmailAccountOffer("signup");
 };
 const qaSwitch=document.getElementById("qaAccountSwitch"),qaReset=document.getElementById("qaAccountReset");
 if(qaSwitch){
   qaSwitch.textContent=qaActive?"Revenir à mon profil réel":"Tester comme nouveau joueur";
   qaSwitch.onclick=()=>{
     const url=new URL(location.href);
     if(qaActive){url.searchParams.delete("qa");url.searchParams.delete("qaFresh");url.searchParams.delete("qaScenario");}else{url.searchParams.set("qa","new");url.searchParams.set("qaFresh","1");}
     location.href=url.pathname+url.search+url.hash;
   };
 }
 for(const button of document.querySelectorAll("[data-qa-scenario]")){
   const id=button.dataset.qaScenario;
   button.setAttribute("aria-pressed",String(qaScenario===id));
   button.onclick=()=>{
     // Leave Analytics before restarting the app with its local QA profile.
     if(v2Shell.active())adminAnalytics?.close();
     const url=new URL(location.href);
     url.searchParams.set("qa","new");url.searchParams.set("qaFresh","1");url.searchParams.set("qaScenario",id);
     location.href=url.pathname+url.search+url.hash;
   };
 }
 // #1266: one prepared moment per published chapter from II (start, end of a
 // constellation, of an adventure, of the chapter), listed from the content model.
 const chapterPick=document.getElementById("qaChapterScenario"),chapterRun=document.getElementById("qaChapterScenarioRun");
 if(chapterPick&&chapterRun){
   const numerals=['','I','II','III','IV','V','VI','VII','VIII','IX','X'];
   chapterPick.replaceChildren(...qaChapterScenarios().map(scenario=>{
     const option=document.createElement("option");
     option.value=scenario.id;
     option.textContent=t(scenario.moment==='start'?'admin.qaMoment.start':scenario.moment==='constellation'?'admin.qaMoment.constellation':scenario.moment==='adventure'?'admin.qaMoment.adventure':'admin.qaMoment.end',{number:numerals[scenario.chapter.number]});
     option.selected=qaScenario===scenario.id;
     return option;
   }));
   chapterRun.setAttribute("aria-pressed",String(!!qaScenario&&qaScenario===chapterPick.value));
   chapterRun.onclick=()=>{
     if(!chapterPick.value)return;
     if(v2Shell.active())adminAnalytics?.close();
     const url=new URL(location.href);
     url.searchParams.set("qa","new");url.searchParams.set("qaFresh","1");url.searchParams.set("qaScenario",chapterPick.value);
     location.href=url.pathname+url.search+url.hash;
   };
 }
 if(qaReset){
   qaReset.hidden=!qaActive;
   qaReset.onclick=()=>lumenConfirm().open({title:t("admin.qaResetTitle"),copy:t("admin.qaResetCopy"),cancel:t("admin.qaResetKeep"),confirm:t("admin.qaResetYes"),tone:"danger",returnFocus:qaReset,onConfirm:()=>{
     Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(key=>key?.startsWith("lumenQa")).forEach(key=>localStorage.removeItem(key));
     const url=new URL(location.href);url.searchParams.set("qa","new");location.href=url.pathname+url.search+url.hash;
   }});
 }
}

// #1251 audience measurement exempt from consent (docs/ANALYTICS_1251.md): signed-in
// accounts only, unless this device objected in Mon espace.
const audiencePlatformNow=()=>audiencePlatform(window,{native:!!LUMEN_NATIVE_VERSION});
function audienceOn(){return commerceSignedIn()&&!audienceOptedOut()}
const {lumenAnonymousId,lumenSessionId,trackLumenEvent,captureReferral,trackDiscoveryOpen,trackInviteClick}=createAnalytics(()=>lumenSupabase,{localStorage,crypto,location,console,qaMode,referrer:document.referrer,
 audienceAllowed:audienceOn,platform:audiencePlatformNow,version:()=>appVersion()});
function currentAttemptAnalytics(extra={}){
 const attempt=attemptEngine.snapshot(),quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 const view=readQuestView(quest,lumenProgress,(quest?canonicalConstellationQuests(quest.constellationId):[]),CONTENT_CONSTELLATIONS);
 return attemptAnalyticsProperties({
  attempt,questIndex:view.legacyIndex,gridSize:n,constellationIndex:view.constellationIndex,constellationName:view.constellationName,
  solvedCount:canonicalScopeProgress(lumenProgress).completed,questAttemptNumber:view.attemptNumber,
  guidedEnabled:guidedErrorsEnabled(),autoMarkingEnabled:!!document.getElementById("autoCross")?.checked
 },{stable_quest_id:view.id,quest_ordinal:view.ordinal,pack_id:view.packId,constellation_id:view.constellationId,grid_revision:attempt?.gridRevision??quest.gridRevision??0,...(socialChallenge?.daily?{daily_day:socialChallenge.day,daily_training:!!socialChallenge.training}:{}),...extra});
}
function trackAttemptEvent(name,extra={}){
 // #1547: a training duel against a companion is never counted as a challenge between players.
 if(socialChallenge?.virtual&&name.startsWith("challenge_"))return;
const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);return trackLumenEvent(name,quest.legacyIndex===null?null:quest.legacyIndex+1,currentAttemptAnalytics(extra))}

let lastTrackedPuzzle=null;
function trackCurrentPuzzleStart(){
 const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 if(lastTrackedPuzzle===quest.id)return;
 lastTrackedPuzzle=quest.id;
 trackAttemptEvent('puzzle_start');
}

const appVersion=()=>document.querySelector('meta[name="lumen-build"]')?.content||document.getElementById("lumenVersion")?.textContent||"unknown";
const analyticsContext=()=>({app_version:appVersion(),device:innerWidth<=760?"mobile":"desktop",standalone:!!(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)});
trackLumenEvent("session_start",null,analyticsContext());
void trackDiscoveryOpen(analyticsContext());
function lumenIsStandalone(){
 const display=window.matchMedia&&["standalone","fullscreen","minimal-ui"].some(mode=>window.matchMedia("(display-mode: "+mode+")").matches);
 return !!(display||navigator.standalone||document.referrer.startsWith("android-app://")||window.LUMEN_NATIVE_APP===true);
}
async function lumenAlreadyInstalled(){
 if(lumenIsStandalone()||localStorage.getItem(qaKey("lumenInstalled"))==="1")return true;
 // Android Chrome can report installed related apps once a future Play package
 // is declared in manifest.related_applications. No package ID is guessed here.
 if(typeof navigator.getInstalledRelatedApps==="function"){
  try{const related=await navigator.getInstalledRelatedApps();if(related.some(app=>app.platform==="play"||app.platform==="webapp"))return true}catch(e){console.info("Related apps lookup unavailable",e)}
 }
 return false;
}
const lumenInstallChannel=installationChannel(window);
const playInstall=lumenInstallChannel==="play";
const safariInstall=lumenInstallChannel==="safari";
let lumenInstallPrompt=null,lumenInstallRequestShown=false;
function installOverlayVisible(ids){
 return ids.some(id=>{const el=document.getElementById(id);return el&&!el.hidden&&getComputedStyle(el).display!=="none"});
}
const accountOverlayVisible=()=>installOverlayVisible(["accountOptin","accountInvite"]);
function closeInstallOffers(){
 document.getElementById("installOptin")?.setAttribute("hidden","");
 playInvitation.clear();
}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();if(playInstall||lumenInstallChannel==="installed"||lumenInstallChannel==="android-pwa")return;lumenInstallPrompt=e;if(lumenInstallRequestShown&&!document.getElementById("installOptin")?.hidden)applyRequestedInstallCopy()});
window.addEventListener("appinstalled",()=>{localStorage.setItem(qaKey("lumenInstalled"),"1");localStorage.removeItem(qaKey("lumenInstallLater"));document.getElementById("installOptin")?.setAttribute("hidden","");trackLumenEvent("pwa_installed")});
function applyRequestedInstallCopy(){
 const copy=document.getElementById("installOptinCopy"),btn=document.getElementById("installEnable");
 if(!copy||!btn)return;
 if(playInstall){
  const link=document.createElement("a");
  link.id=btn.id;link.classList.add("primary","install-play-link");link.href=PLAY_STORE_URL;
  link.target="_blank";link.rel="noopener";link.dataset.gameText="playInvite.install";
  link.textContent=t("playInvite.install");
  link.addEventListener("click",dismissInstallLater);
  btn.replaceWith(link);
  copy.dataset.gameText="install.playCopy";copy.textContent=t("install.playCopy");
  const later=document.getElementById("installLater");
  later.dataset.gameText="install.playWeb";later.textContent=t("install.playWeb");
  applyInstallGuestWarning(false);
  return;
 }
 const text=requestedInstallCopy({prompt:!!lumenInstallPrompt,ios:safariInstall});
 copy.textContent=text.copy;btn.textContent=text.button;
 applyInstallGuestWarning(safariInstall);
}
// #832: never block the install; only make the storage boundary explicit.
function applyInstallGuestWarning(ios){
 const warning=installGuestWarning({ios,guest:!lumenUser&&!qaActive});
 const box=document.getElementById("installOptinWarning"),create=document.getElementById("installCreateAccount");
 if(box){box.textContent=warning||"";box.hidden=!warning}
 if(create)create.hidden=!warning;
}
function installCreateAccountFirst(){
 const box=document.getElementById("installOptin");if(box)box.hidden=true;
 trackLumenEvent("pwa_install_account_first",null,{qa:qaActive});
 openEmailAccountOffer("signup");
}
// #748: the visitor explicitly asked to install from the presentation page, so the
// "after quest 12" rule does not apply; an installed app is never asked again.
async function offerRequestedInstall(waited=0){
 if(!lumenInstallRequested||lumenInstallRequestShown||await lumenAlreadyInstalled())return;
 // The first-visit welcome makes the game inert: offer right after it, never under it.
 if(firstWelcome?.active||accountOverlayVisible()||playInvitation.active()){if(waited<600)setTimeout(()=>void offerRequestedInstall(waited+1),700);return}
 const box=document.getElementById("installOptin");if(!box)return;
 lumenInstallRequestShown=true;applyRequestedInstallCopy();box.hidden=false;
 if(!playInstall)trackLumenEvent("pwa_install_offer",null,{ios:safariInstall,qa:qaActive});
}
async function maybeOfferInstall(){
 // Do not disrupt the 1-11 onboarding, the account screen, its invitation or other modals.
 if(playInstall||solvedCount()<12||await lumenAlreadyInstalled())return;
 if(accountOverlayVisible()||installOverlayVisible(["badgeUnlockOverlay","autoCrossUnlockOverlay","autonomyOverlay","tutorialOverlay","skyReveal","successOverlay","pushOptin"]))return;
 const last=Number(localStorage.getItem(qaKey("lumenInstallLater"))||0);
 if(last&&Date.now()-last<7*86400000)return;
 const box=document.getElementById("installOptin"),copy=document.getElementById("installOptinCopy"),btn=document.getElementById("installEnable");
 if(!box||!copy||!btn)return;
 const ios=safariInstall;
 // Chromium browsers without an install prompt should not display a dead CTA.
 if(!ios&&!lumenInstallPrompt)return;
 const instructions=requestedInstallCopy({prompt:!!lumenInstallPrompt,ios});
 copy.textContent=instructions.copy;btn.textContent=instructions.button;
 applyInstallGuestWarning(ios);
 box.hidden=false;trackLumenEvent("pwa_install_offer",null,{ios,qa:qaActive});
}

async function installLumen(){const box=document.getElementById("installOptin"),ios=safariInstall;if(ios&&!lumenInstallPrompt){box.hidden=true;localStorage.setItem(qaKey("lumenInstallLater"),String(Date.now()));return}if(!lumenInstallPrompt){box.hidden=true;return}const p=lumenInstallPrompt;lumenInstallPrompt=null;await p.prompt();const choice=await p.userChoice;trackLumenEvent("pwa_install_choice",null,{outcome:choice.outcome,qa:qaActive});box.hidden=true;if(choice.outcome==="dismissed")localStorage.setItem(qaKey("lumenInstallLater"),String(Date.now()))}
const lumenShare=createShareDialog(document,navigator,t,{locale:contentLocale,hold:()=>menuPause.hold()});
function shareLumen(origin){void trackInviteClick();void lumenShare.invite(origin)}
// Bound once for every mode (guest, signed in, QA); the social entry reuses it.
// #1115: the V2 Mon espace row closes its menu on tap; its fallback dialog is anchored
// to the still visible Mon espace button, which also gets the focus back.
for(const id of ["mySpaceShareLumen","inviteLumenFriends"]){const button=document.getElementById(id);if(!button)continue;if(id!=="inviteLumenFriends")button.onclick=()=>shareLumen(id==="mySpaceShareLumen"?document.getElementById("mobileAccount"):button);
 // #932 Lot C: fetch the promotional picture ahead of the click, never on load.
 for(const event of ["pointerenter","focus","touchstart"])button.addEventListener(event,()=>void lumenShare.warmPromo(),{passive:true,once:true})}
// One background fetch (~90 KB, current language) so the first Android tap can
// already attach the picture; it never touches the game.
setTimeout(()=>void lumenShare.warmPromo(),8000);
function showShareToast(t){let e=document.createElement("div");e.className="share-toast";e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),1800)}
function successAchievement(){
 const canonicalQuest=activeQuest(),view=readQuestView(canonicalQuest,lumenProgress,(canonicalQuest?canonicalConstellationQuests(canonicalQuest.constellationId):[]),CONTENT_CONSTELLATIONS);
 const name=(localePreference?.locale&&localePreference.locale!=='fr'?constellationDisplayName(view.constellationId,t,view.constellationName):view.constellationName)||t('results.achievement.unknown');
 const canonicalNumber=view.ordinal,ch={name},range={count:view.total},pos=view.position;
 const attempt=attemptEngine.snapshot(),secs=activeGameSeconds();
 const run={...performanceAttempt({questIndex:view.ordinal-1,seconds:secs,assistanceUsed:!!attempt?.assistanceUsed,
  mistakeCommitted:!!attempt?.mistakeCommitted,unlockedQuestCount:Math.max(view.ordinal,canonicalScopeProgress(lumenProgress).completed)}),qualifying:!!attempt?.qualifying};
 const {completed:solved,total:availableQuests}=unlockedAdventureProgress(lumenProgress,lumenEntitlements,attemptEngine.snapshot());
 const quest=canonicalNumber,time=formatDuration(secs);
 let kicker=t('results.achievement.quest',{quest});
 let main=t('results.achievement.members',{name,position:pos,total:range.count});
 let detail=t('results.achievement.progress',{solved,total:availableQuests});
 const milestone=canonicalQuestMilestone(canonicalQuest);
 if(milestone?.kind==="boss"&&canonicalScopeProgress(lumenProgress,{constellationId:canonicalQuest.constellationId}).complete){
  kicker=t('results.achievement.constellation');main=name;
 }else if(run.qualifying&&run.mastery){
  kicker=t('results.achievement.mastery');main=t('results.achievement.masteryDetail');detail=t('results.achievement.masteryRun',{name,quest,time});
 }else if(run.qualifying&&run.noError){
  kicker=t('results.achievement.noError');main=t('results.achievement.questName',{name,quest});detail=t('results.achievement.cleanRun',{time});
 }else if(run.qualifying&&run.speed){
  kicker=t('results.achievement.speed');main=t('results.achievement.speedRun',{quest,time});detail=name;
 }else if(run.qualifying&&run.autonomy){
  kicker=t('results.achievement.autonomy');main=t('results.achievement.questName',{name,quest});detail=t('results.achievement.unaided',{time});
 }
 return {kicker,main,detail,ch,pos,total:range.count,solved,run,secs,canonicalNumber,canonicalTotal:canonicalQuestList().length};
}
function renderSuccessAchievement(){
 const a=successAchievement(),k=document.getElementById("successAchievementKicker"),m=document.getElementById("successAchievementMain"),d=document.getElementById("successAchievementDetail");
 if(k)k.textContent=a.kicker;if(m)m.textContent=a.main;if(d)d.textContent=a.detail;
}

captureReferral();

let lumenProgress=loadLumenProgress(),usedHintThisGame=false,questStarted=true,questFailed=false;
// A canonical-only quest is never mapped to an old numeric save index.
let canonicalVictoryInFlight=null;
let canonicalActiveQuest=null,canonicalResumeOwner=null;if(!lumenProgress.xp)lumenProgress.xp=0;if(!lumenProgress.challenges)lumenProgress.challenges={};if(!lumenProgress.stars)lumenProgress.stars={};if(!Number.isFinite(lumenProgress.shards))lumenProgress.shards=3;if(!lumenProgress.performances)lumenProgress.performances={};
if(!lumenProgress.daily)lumenProgress.daily={dates:{},rewards:{}};if(!Number.isFinite(lumenProgress.skyScore))lumenProgress.skyScore=null;

function dailyStreak(){return streakFromDates(lumenProgress.daily.dates,localDateKey())}
// Show the loss transition only when the account history is ready, once per lost series.
function maybeShowStreakLoss(){
 if(!DAILY_LIGHT_STREAK_ENABLED)return;
 if(authSessionPending||(lumenUser&&!cloudProfileReady))return;
 const loss=lostStreak(lumenProgress.daily?.dates,localDateKey());
 if(!loss)return;
 const key="lumenStreakLossShownV1:"+(lumenUser?.id||"guest")+":"+loss.last;
 try{if(localStorage.getItem(key)==="1")return;localStorage.setItem(key,"1")}catch(_){}
 const modal=document.getElementById("streakLossModal");if(!modal)return;
 const count=document.getElementById("streakLossCount");if(count)count.textContent=loss.prior+" jours de lumière";
 modal.hidden=false;
}
function closeStreakLoss(){
 const modal=document.getElementById("streakLossModal");if(modal)modal.hidden=true;
}
function setupStreakLoss(){
 // The modal is declared inside #mapModal in HTML. Move it to the body so
 // a closed sky dialog cannot hide the preview or the normal startup animation.
 const lossModal=document.getElementById("streakLossModal");
 if(lossModal&&lossModal.parentElement!==document.body)document.body.appendChild(lossModal);
 const qaPreview=document.getElementById("qaPreviewStreakLoss");
 if(qaPreview){
  qaPreview.hidden=!qaActive;
  if(!DAILY_LIGHT_STREAK_ENABLED)qaPreview.hidden=true;
  qaPreview.addEventListener("click",()=>{
   if(!qaActive)return;
   if(!DAILY_LIGHT_STREAK_ENABLED)return;
   const menu=document.getElementById("mobileAuthPopover");if(menu)menu.hidden=true;
   const count=document.getElementById("streakLossCount");if(count)count.textContent="4 jours de lumière · aperçu QA";
   const modal=document.getElementById("streakLossModal");if(!modal)return;
   modal.hidden=false;
   const shard=modal.querySelector(".streak-loss-stars .shatter");
   if(shard){shard.style.animation="none";void shard.offsetWidth;shard.style.animation=""}
  });
 }
 const restart=document.getElementById("streakLossRestart");
 const returnToPlay=()=>{
  closeStreakLoss();
  const map=document.getElementById("mapModal");
  if(map)map.hidden=true;
  // QA preview only closes; a qualified quest is still required to earn a new streak.
 };
 if(restart){
  restart.onclick=event=>{event.preventDefault();event.stopPropagation();returnToPlay()};
  // A mobile overlay can intercept the synthesized click before it reaches the
  // button. Capture the real tap by coordinates, regardless of its event target.
  document.addEventListener("pointerup",event=>{
   if(lossModal?.hidden||event.pointerType==="mouse")return;
   const rect=restart.getBoundingClientRect();
   if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
   event.preventDefault();
   event.stopImmediatePropagation();
   returnToPlay();
  },true);
 }
}
function renderDaily(){
 if(!DAILY_LIGHT_STREAK_ENABLED){hideDailyLightStreak();return}
 const stars=document.getElementById("dailyStars");if(!stars)return;stars.innerHTML="";
 // Never present a transient zero while authenticated daily history is hydrating.
 if(authSessionPending||(lumenUser&&!cloudProfileReady)){
  const meta=document.getElementById("dailyMeta"),title=document.getElementById("dailyTitle");
  if(title)title.textContent="Synchronisation de ta Série de lumière…";
  if(meta)meta.textContent="Historique en cours de chargement";
  return;
 }
 const today=localDateKey(),status=dailyState(lumenProgress.daily.dates,today),streak=status.streak,cycle=cycleDay(streak);
 const visual=streakVisual(lumenProgress.daily.dates,today);
 const highlightedIndex=status.done?visual.slots.findLastIndex(slot=>slot.kind==="lit"):visual.focus;
 for(const [i,slot] of visual.slots.entries()){const e=document.createElement("span");e.className="daily-star "+slot.kind+(i===highlightedIndex?" today":"");e.textContent="✦";stars.appendChild(e)}
 const protectedLabel=document.getElementById("dailyProtection");if(protectedLabel)protectedLabel.hidden=!visual.missed;
 document.getElementById("dailyTitle").textContent=visual.protectedDay?"Lumière du jour protégée":status.done?"Lumière du jour entretenue":"Joue aujourd’hui pour continuer ta Série";
 document.getElementById("dailyMeta").textContent="Série · "+streak+" jour"+(streak>1?"s":"")+(visual.missed?" · 1 jour manqué":" · Cycle "+cycle+"/7");
 const card=document.getElementById("dailyCard"),compact=document.getElementById("dailyCompactHelp");if(card)card.hidden=false;if(compact)compact.hidden=true;
 const ms=document.getElementById("mobileStreak");if(ms)ms.textContent="🔥 "+streak;
 const infoStars=document.getElementById("dailyInfoStars");if(infoStars){infoStars.innerHTML="";for(let i=1;i<=7;i++){let e=document.createElement("span");e.className=i<=cycle?"on":"";e.textContent="✦";infoStars.appendChild(e)}}
 const infoStatus=document.getElementById("dailyInfoStatus");if(infoStatus)infoStatus.textContent=status.done?"✓ Aujourd’hui validé · série de "+streak+" jour"+(streak>1?"s":""):status.grace?"Ta Série de lumière est protégée aujourd’hui. Joue pour la continuer.":"Aujourd’hui : réussis une nouvelle quête ou améliore un badge éligible.";
}
// #752: no card, compact entry, help or celebration while the Série is paused.
function hideDailyLightStreak(){
 for(const id of ["dailyCard","dailyCompactHelp","dailyHelpModal","dailyCelebration","streakLossModal","dailyInfoPopover","mobileStreak"]){const e=document.getElementById(id);if(e)e.hidden=true}
}
function maybeShowReturnWelcome(){
 const today=localDateKey(),key="lumenWelcomeDayV1",seen=localStorage.getItem(key),hasHistory=Object.keys(lumenProgress.solved||{}).length>0||Object.keys(lumenProgress.daily.dates||{}).length>0;
 if(seen===today||!hasHistory)return;
 localStorage.setItem(key,today);
 const toast=document.getElementById("returnToast"),copy=document.getElementById("returnToastCopy"),stars=document.getElementById("returnToastStars");if(!toast)return;
 const status=dailyState(lumenProgress.daily.dates,today),streak=status.streak,cycle=cycleDay(streak);
 if(!DAILY_LIGHT_STREAK_ENABLED){copy.textContent=t('return.explore');stars.hidden=true;toast.hidden=false;const close=()=>{toast.classList.add("hide");setTimeout(()=>toast.hidden=true,260)};setTimeout(close,5200);return}
 copy.textContent=t(status.done?'return.saved':status.grace?'return.protected':'return.explore');
 stars.textContent="✦".repeat(cycle)+"·".repeat(7-cycle);toast.hidden=false;
 const close=()=>{toast.classList.add("hide");setTimeout(()=>toast.hidden=true,260)};setTimeout(close,5200);
}
// A single celebration per validated calendar day, even across reloads.
function scheduleDailyCelebration(claim){
 if(!claim?.credited)return;
 if(!DAILY_LIGHT_STREAK_ENABLED)return;
 const day=localDateKey(),key="lumenDailyCelebratedV1:"+day;
 try{if(localStorage.getItem(key)==="1")return;localStorage.setItem(key,"1")}catch(_){}
 setTimeout(()=>{if(localDateKey()===day)showDailyCelebration(claim)},1600);
}
function showDailyCelebration(claim){
 if(!claim)return;
 const state=dailyState(lumenProgress.daily.dates,localDateKey()),streak=state.streak,cycle=cycleDay(streak),modal=document.getElementById("dailyCelebration");if(!modal)return;
 const stars=document.getElementById("dailyCelebrationStars");stars.replaceChildren();for(let i=1;i<=7;i++){const star=document.createElement("span");star.textContent="✦";star.className=i<=cycle?"on":"";stars.appendChild(star)}
 document.getElementById("dailyCelebrationCount").textContent=streak+" jour"+(streak>1?"s":"")+" de lumière · Jour "+cycle+"/7";
 modal.hidden=false;document.getElementById("dailyCelebrationContinue")?.focus();
}
function setupDailyCelebration(){
 const modal=document.getElementById("dailyCelebration"),close=document.getElementById("dailyCelebrationContinue");if(close)close.onclick=()=>{modal.hidden=true};if(modal)modal.onclick=e=>{if(e.target===modal)modal.hidden=true};
 const help=document.getElementById("dailyHelpModal"),hide=()=>{help.hidden=true};for(const id of ["dailyHelp","dailyCompactHelp"]){const btn=document.getElementById(id);if(btn)btn.onclick=()=>{const s=dailyState(lumenProgress.daily.dates,localDateKey());document.getElementById("dailyHelpCurrent").textContent="Série actuelle : "+s.streak+" jour(s). "+(s.done?"Aujourd’hui validé.":s.grace?"Jour de grâce.":"Joue aujourd’hui pour continuer.");help.hidden=false;document.getElementById("dailyHelpClose")?.focus()}}document.getElementById("dailyHelpClose")?.addEventListener("click",hide);if(help)help.onclick=e=>{if(e.target===help)hide()};document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(modal&&!modal.hidden)modal.hidden=true;if(help&&!help.hidden)hide()}});
}
setupDailyCelebration();
setupStreakLoss();
async function completeDaily(){
 if(persistenceModel.lumenUser){
   const wasValidated=!!lumenProgress.daily?.dates?.[localDateKey()];
   const claim=await cloudSaveDaily(localDateKey(),levelIndex);
   if(!claim)return null;
   await cloudMergeDaily();
   if(!wasValidated&&lumenProgress.daily?.dates?.[localDateKey()]&&claim.credited!==false){renderDaily();scheduleDailyCelebration({...claim,credited:true})}
   return claim;
 }
 const today=localDateKey(),result=grantDaily(lumenProgress,today,{rewards:false});if(!result.credited)return result;
 saveLumenProgress();renderDaily();
 scheduleDailyCelebration(result);
 return result;
}

let legacyAttempt=null;try{legacyAttempt=JSON.parse(localStorage.getItem(qaKey("lumenActiveAttemptV1")))}catch(_){}
if(preserveStartedAdventureAccess(lumenProgress,legacyAttempt))saveLumenProgress();
let sequentialSolvedCount=normalizeSequentialProgress();

const LUMEN_PUSH_PUBLIC_KEY="BCL-qkJ1SC1tTi8VMB080_bbliipUDgx2KyrQ1u8hL9HX-EL8xYNPjT1m6Sa8InjWQjjeizlSw1_CuYE_Rn3bqk";
const LUMEN_PUSH_URL=LUMEN_SUPABASE_URL+"/functions/v1/lumen-push";
function pushKey(s){const p="=".repeat((4-s.length%4)%4),b=(s+p).replace(/-/g,"+").replace(/_/g,"/"),raw=atob(b);return Uint8Array.from([...raw].map(x=>x.charCodeAt(0)))}
async function currentPushSubscription(){if(!("serviceWorker"in navigator))return null;const reg=await navigator.serviceWorker.ready;return reg.pushManager.getSubscription()}
async function pushApi(action,extra={}){
 try{
  const session=await lumenSupabase?.auth?.getSession?.(),token=session?.data?.session?.access_token;
  const headers={"Content-Type":"application/json"};if(token)headers.Authorization="Bearer "+token;
  await fetch(LUMEN_PUSH_URL,{method:"POST",headers,body:JSON.stringify({action,anonymous_id:lumenAnonymousId,...extra})});
 }catch(e){console.warn("LUMEN push",e)}
}
async function enableLumenPush(){
 if(!("Notification"in window)||!("PushManager"in window)){showRewardToast(t('push.remindersUnsupported'));return}
 const optin=document.getElementById("pushOptin");
 // Close LUMEN's prompt before Android takes over, so it cannot reappear behind the system dialog.
 optin.hidden=true;
 let permission;
 try{permission=await Notification.requestPermission()}catch(e){optin.hidden=false;return}
 if(permission!=="granted"){localStorage.setItem("lumenPushChoice","denied");return}
 try{
  const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKey(LUMEN_PUSH_PUBLIC_KEY)});
  await pushApi("subscribe",{subscription:sub.toJSON(),social_enabled:true});localStorage.setItem("lumenPushChoice","enabled");showRewardToast(t('push.enabled'));
 }catch(e){console.warn("LUMEN push subscribe",e);localStorage.removeItem("lumenPushChoice");showRewardToast(t('push.enableFailed'))}
}
async function markLumenSeen(){if(localStorage.getItem("lumenPushChoice")!=="enabled")return;const sub=await currentPushSubscription();if(sub){await pushApi("subscribe",{subscription:sub.toJSON(),social_enabled:true});pushApi("seen",{endpoint:sub.endpoint})}}
function maybeOfferPush(){if(challengeInvite.open())return;if(friendsShare.open()||playRating.open())return;if(solvedCount()<3||localStorage.getItem("lumenPushChoice"))return;if(!("Notification"in window)||Notification.permission==="denied")return;document.getElementById("pushOptin").hidden=false}
async function disableLumenPush(){const sub=await currentPushSubscription();if(sub){await pushApi("unsubscribe",{endpoint:sub.endpoint});await sub.unsubscribe()}localStorage.setItem("lumenPushChoice","off");}


function challengeDisplayName(){
 return normalizeChallengeName(lumenNickname||localStorage.getItem("lumenGuestName")||"");
}
const challengeClient=createChallengeClient(lumenSupabase,{
 getUserId:()=>lumenUser?.id||null,
 getAnonymousId:()=>lumenAnonymousId,
 getDisplayName:()=>challengeDisplayName()
});
function askChallengeName(){
 const current=challengeDisplayName();if(validChallengeName(current))return Promise.resolve(current);
 const modal=document.getElementById("challengeNameModal"),input=document.getElementById("challengeNameInput"),error=document.getElementById("challengeNameError");
 modal.hidden=false;input.value=current;input.focus();
 return new Promise(resolve=>{
  const finish=value=>{modal.hidden=true;document.getElementById("challengeNameSave").onclick=null;document.getElementById("challengeNameCancel").onclick=null;resolve(value)};
  document.getElementById("challengeNameSave").onclick=()=>{
   const value=normalizeChallengeName(input.value);if(!validChallengeName(value)){error.textContent="Choisis un prénom ou pseudo de 2 à 24 caractères.";return}
   error.textContent="";localStorage.setItem("lumenGuestName",value);if(!lumenNickname)lumenNickname=value;finish(value);
  };
  document.getElementById("challengeNameCancel").onclick=()=>finish("");
 });
}
// #1507: the link sent to a friend; the one above stays the game's own address.
function challengeShareUrl(id){const u=new URL(smartLinkUrl(contentLocale(),{challenge:id}));return location.origin+u.pathname+u.search}
function socialChallengeUrl(id){const u=new URL(location.origin+location.pathname);u.searchParams.set("challenge",id);return u.toString()}
// #889: Défier follows the confirmed qualification of this run (first win or
// replay); the snapshot records its provenance and never claims a first play.
function configureVictoryChallenge({priorPerformance,run,snapshot,firstCompletion,supported=true,cooldownMs=0}){
 const socialEligibility=challengeEligibility({priorPerformance,run,firstCompletion});
 lastChallengeOffer=supported&&socialEligibility.canChallenge?{eligibility:socialEligibility,snapshot:{...snapshot,firstPlay:socialEligibility.firstPlay,qualifying:true}}:null;
 const shareBtn=document.getElementById('successShare'),remarkable=document.getElementById('remarkableChallenge'),reason=document.getElementById('successChallengeReason');
 const explanation=!supported?t('challenge.unsupported'):!socialEligibility.canChallenge?t('challenge.needsQualifying')+(cooldownMs>0?' '+localizedBadgeCooldown(cooldownMs)+'.':''):'';
 if(shareBtn){shareBtn.hidden=!socialEligibility.canChallenge;shareBtn.disabled=!supported;shareBtn.classList.toggle('remarkable',supported&&socialEligibility.remarkable);shareBtn.title=explanation}
 if(remarkable){remarkable.hidden=!supported||!socialEligibility.remarkable;const title=remarkable.querySelector?.('strong');if(title)title.textContent=socialEligibility.firstPlay?'✦ MAÎTRISE DU PREMIER COUP !':'✦ MAÎTRISE EN REJEU QUALIFIANT'}
 if(reason){reason.hidden=!explanation;reason.textContent=explanation}
}
let challengeCreationPending=false;
async function createSocialChallengeFromSuccess(){
 if(challengeCreationPending||!lastChallengeOffer?.eligibility?.canChallenge)return;
 const offer=lastChallengeOffer;challengeCreationPending=true;
 try{
  const name=await askChallengeName();if(!name||lastChallengeOffer!==offer)return;
  if(!offer.url){
   const created=await challengeClient.create(offer.snapshot),id=created?.challenge_id;if(!id)throw new Error("missing_challenge_id");
   offer.url=challengeShareUrl(id);offer.challengeId=id;trackLumenEvent("challenge_created",offer.snapshot.questId,{remarkable:!!offer.eligibility.remarkable,run_kind:offer.snapshot.firstPlay===false?'replay':'first',stable_quest_id:offer.snapshot.stableQuestId??null,quest_ordinal:offer.snapshot.questOrdinal??null,grid_revision:offer.snapshot.gridRevision??0});
  }
  if(lastChallengeOffer!==offer)return;
  pendingChallengeUrl=offer.url;pendingChallengeId=offer.challengeId||null;
  const sendFriend=document.getElementById("challengeSendFriend");if(sendFriend)sendFriend.hidden=!lumenUser||!pendingChallengeId;
  const copy=document.getElementById("challengeShareCopy");const firstPlay=offer.snapshot.firstPlay!==false;copy.textContent=offer.eligibility.remarkable?(firstPlay?"✦ Maîtrise du premier coup. À ton ami de relever le défi !":"✦ Maîtrise sur un rejeu qualifiant. À ton ami de relever le défi !"):(firstPlay?"Ta première performance est figée. À ton ami de faire mieux en une tentative.":"Ta performance de rejeu qualifiant est figée. À ton ami de faire mieux en une tentative.");
  openChallengeShareModal();
  maybeOfferSocialPush();
 }catch(e){console.warn("challenge create",e);showRewardToast(e?.message==='challenge_replay_unavailable'?"Défier depuis un rejeu sera possible après la mise à jour du serveur":"Impossible de créer le défi pour le moment")}
 finally{challengeCreationPending=false}
}
function openChallengeShareModal(){
  const modal=document.getElementById("challengeShareModal");modal.hidden=false;
  const qr=document.getElementById("challengeQr");if(qr){qr.replaceChildren();if(typeof window.QRCode==="function")new window.QRCode(qr,{text:pendingChallengeUrl,width:220,height:220,correctLevel:window.QRCode.CorrectLevel.M});else qr.textContent="QR code indisponible : utilise Copier le lien.";}
}
// #1547: ranking names, results and training duels. One card for the page.
const socialRpc=(name,args)=>lumenSupabase?.rpc(name,args)||Promise.resolve({error:{code:"PGRST202"}});
const playerDuels=createPlayerDuels(socialRpc),virtualDuels=createVirtualDuels(socialRpc);
let playerCardView=null;
function playerCard(){
 return playerCardView??=createPlayerCard({document,t,duels:playerDuels,virtual:virtualDuels,formatDuration,
  signedIn:()=>!!lumenUser&&!qaActive,
  onSignIn:target=>{rememberTarget(sessionStorage,target);document.getElementById('mobileAccount')?.click()},
  resolveQuest:quest=>{const q=canonicalQuestById(quest?.id);return q&&(q.gridRevision??0)===(quest.gridRevision??0)?q:null},
  questLabel:quest=>t('v2.compQuest',{number:quest.ordinal}),
  playableQuests:()=>canonicalQuestList().filter(q=>questIsCompleted(lumenProgress,q.id)).slice(-12).reverse(),
  onVirtualDuel:id=>{location.href=virtualDuelUrl(id)},
  onShare:id=>{pendingChallengeUrl=challengeShareUrl(id);pendingChallengeId=id;const send=document.getElementById("challengeSendFriend");if(send)send.hidden=false;
   document.getElementById("challengeShareCopy").textContent=t('playerCard.shareCopy');openChallengeShareModal()}});
}
function virtualDuelUrl(id){const u=new URL(location.origin+location.pathname);u.searchParams.set('duel',id);return u.toString()}
function openRankingTarget(target){void playerCard().open(target)}
document.addEventListener('click',event=>{
 // A drag that ends on a name, or a button of the same row, is not a tap on the player.
 const other=event.target.closest?.('button,a,summary');if(other&&!other.matches('.player-link'))return;
 const target=rankingTarget(event.target);if(target)openRankingTarget(target);
});
// Signed in from the card: the same player and grid come back, nothing is sent.
function resumeRankingTarget(){if(!lumenUser||qaActive)return;const target=takeTarget(sessionStorage);if(target)openRankingTarget(target)}
async function rematchCompanion(duel){
 try{const next=await virtualDuels.create(duel.companion,{id:duel.stable_quest_id,gridRevision:duel.grid_revision});location.href=virtualDuelUrl(next.challenge_id)}
 catch(e){console.warn("rematch",e);showRewardToast(t(duelErrorKey(e)))}
}
// Own history of training duels, under « Mes défis » and never mixed with friends.
async function renderVirtualDuels(){
 const host=document.getElementById('myVirtualDuels');if(!host)return;host.replaceChildren();
 if(!lumenUser||qaActive)return;const owner=lumenUser.id;
 let rows=[];try{rows=await virtualDuels.list()}catch{return}
 if(!rows.length||lumenUser?.id!==owner)return;
 host.innerHTML='<h3>'+escapeHtml(t('playerCard.history'))+'</h3>'+rows.map((row,i)=>renderDuelRow(duelFromChallenge(row),duelContext({action:'<button type="button" data-virtual-duel="'+i+'">'+escapeHtml(t(row.participant_status==='started'?'duel.resume':'playerCard.rematch'))+'</button>'}))).join('');
 host.onclick=event=>{const b=event.target.closest('[data-virtual-duel]');if(!b)return;const row=rows[Number(b.dataset.virtualDuel)];
  if(row.participant_status==='started')location.href=virtualDuelUrl(row.challenge_id);else void rematchCompanion(row)};
}
async function sharePendingChallenge(){
 if(!pendingChallengeUrl)return;const text=t("share.challengeText");
 try{if(navigator.share){await navigator.share({title:t("share.challengeTitle"),text,url:pendingChallengeUrl});trackAttemptEvent("challenge_share_completed",{method:"native"})}else{await navigator.clipboard.writeText(text+"\n"+pendingChallengeUrl);showShareToast(t("share.challengeCopied"))}}catch(e){if(e?.name!=="AbortError")console.warn("challenge share",e)}
}
async function copyPendingChallenge(){if(!pendingChallengeUrl)return;await navigator.clipboard.writeText(pendingChallengeUrl);showShareToast(t("share.challengeCopied"));trackAttemptEvent("challenge_share_completed",{method:"copy"})}
function maybeOfferSocialPush(){
 if(localStorage.getItem("lumenPushChoice")==="enabled"||!("Notification"in window)||Notification.permission==="denied")return;
 const box=document.getElementById("pushOptin");if(!box)return;box.querySelector("h2").textContent=t('push.challengeTitle');box.querySelector("p").textContent=t('push.challengeCopy');box.hidden=false;
}
function escapeHtml(v){const d=document.createElement("div");d.textContent=String(v??"");return d.innerHTML}
// #896 duel presentation (lists and detail card share one context).
let myChallengeRows=[],lastFriendInbox=null,duelReturnFocus=null;const receivedDuels=new Map();
function duelContext(extra={}){return {t,formatDuration,questLabel:row=>row?challengeQuestLabel(row):'',currentRevision:row=>{const id=row?.stable_quest_id;if(!id)return NaN;try{return canonicalQuestById(id)?.gridRevision??0}catch{return NaN}},...extra}}
function showDuelCard(duel,{linkFlow=false}={}){
 const modal=document.getElementById("challengeResultModal");if(!modal||!duel)return;
 document.getElementById("challengeResultTitle").textContent=t("duel.result");
 document.getElementById("challengeResultBody").innerHTML=renderDuelCard(duel,duelContext());
 const close=document.getElementById("challengeResultClose"),copy=document.getElementById("challengeResultCopy"),home=document.getElementById("challengeResultHome");
 if(home)home.hidden=!linkFlow;if(close)close.hidden=linkFlow;
 if(copy){copy.hidden=duel.role!=='sender'||!duel.challengeId;copy.dataset.copyLink=duel.challengeId||''}
 if(!linkFlow){const reshare=document.getElementById("challengeResultReshare");if(reshare)reshare.hidden=true}
 duelReturnFocus=linkFlow?null:document.activeElement;
 modal.hidden=false;(linkFlow?home:close)?.focus({preventScroll:true});
}
function closeDuelCard(){document.getElementById("challengeResultModal").hidden=true;duelReturnFocus?.focus?.({preventScroll:true});duelReturnFocus=null}
async function copyDuelLink(id){
 try{await navigator.clipboard.writeText(challengeShareUrl(id));showShareToast(t("duel.linkCopied"))}
 catch{void lumenShare.text({title:t("duel.copyLink"),text:"",url:challengeShareUrl(id)})}
}
function handleDuelAction(event){
 const open=event.target.closest("[data-duel-open]"),copy=event.target.closest("[data-copy-link]");
 if(open){const [id,index]=open.dataset.duelOpen.split("|"),row=myChallengeRows.find(r=>r.challenge_id===id),p=row?.participants?.[Number(index)];if(row&&p)showDuelCard(duelFromSentRow(row,p));return}
 if(copy)void copyDuelLink(copy.dataset.copyLink);
}
// #1547: the end of a training duel. Only its own row is written; a failed send keeps the
// attempt and offers to send again, without a result that the server does not have.
async function finishVirtualDuel(result){
 const duel=socialChallenge;
 try{const saved=await virtualDuels.finish(duel.challenge_id,result);if(socialChallenge!==duel)return;
  socialChallenge={...saved,attemptOwner:duel.attemptOwner};await showSocialChallengeResult(socialChallenge)}
 catch(e){
  console.warn("virtual duel finish",e);if(socialChallenge!==duel)return;
  lumenConfirm().open({title:t('playerCard.unsavedTitle'),copy:t('playerCard.unsaved'),cancel:t('playerCard.leaveDuel'),confirm:t('app.retry'),onConfirm:()=>finishVirtualDuel(result)});
 }
}
async function showSocialChallengeResult(data){
 if(!data)return;const modal=document.getElementById("challengeResultModal"),title=document.getElementById("challengeResultTitle"),body=document.getElementById("challengeResultBody");
 // #896: one duel card (verdict, both times, gap) with the existing #18 rule.
 showDuelCard(duelFromChallenge({...data,participant_display_name:data.participant_display_name||challengeDisplayName()}),{linkFlow:true});
 const rematch=document.getElementById("challengeResultRematch");if(rematch){rematch.hidden=!data.virtual;rematch.onclick=()=>void rematchCompanion(data)}
 modal.classList.toggle('duel-celebration',!!data.virtual&&!!modal.querySelector('.duel-card.duel-won'));
 if(data.virtual){const reshare=document.getElementById("challengeResultReshare");if(reshare)reshare.hidden=true;return}
 const reshare=document.getElementById("challengeResultReshare"),canPass=data.participant_status==="completed"&&!data.previously_played;
 if(reshare){reshare.hidden=!canPass;if(canPass)reshare.classList.toggle("remarkable",!!data.participant_mastery)}
 if(canPass)lastChallengeOffer={eligibility:{firstPlay:true,remarkable:!!data.participant_mastery,canChallenge:true},snapshot:challengeSnapshot({quest:resolveChallengeQuest(data),seconds:data.participant_duration_seconds,run:{autonomy:data.participant_autonomy,speed:data.participant_speed,mastery:data.participant_mastery,qualifying:true},assistanceUsed:data.participant_assistance_used,firstPlay:true})};
 trackLumenEvent("challenge_result_viewed",data.puzzle_id??null,{status:data.participant_status,stable_quest_id:data.stable_quest_id??null,grid_revision:data.grid_revision??0});
}
async function finishSocialChallenge(status){
 if(socialChallenge?.daily)return finishDaily(status);
 const seconds=activeGameSeconds(),assisted=!!attemptEngine.snapshot()?.assistanceUsed,run=performanceAttempt({questIndex:activeQuestOrdinal()-1,seconds,assistanceUsed:assisted,mistakeCommitted:!!attemptEngine.snapshot()?.mistakeCommitted});
 if(socialChallenge?.virtual)return finishVirtualDuel({status,durationSeconds:seconds,autonomy:run.autonomy,speed:run.speed,mastery:run.mastery,assistanceUsed:assisted});
 try{await challengeClient.finish(socialChallenge.challenge_id,{status,durationSeconds:seconds,autonomy:run.autonomy,speed:run.speed,mastery:run.mastery,assistanceUsed:assisted,gridRevision:socialChallenge.grid_revision??0});await pushApi("challenge_result",{challenge_id:socialChallenge.challenge_id});socialChallenge=await challengeClient.get(socialChallenge.challenge_id);await showSocialChallengeResult(socialChallenge)}catch(e){console.warn("challenge finish",e);showRewardToast("Résultat enregistré localement ; synchronisation à réessayer")}
}
function celebrateSocialChallengeSuccess(){
 if(celebrated)return;
 if(socialChallenge?.daily){celebrated=true;attemptEngine.complete();clearInterval(timer);clock();board.classList.add("win");finishSocialChallenge("completed");return}trackAttemptEvent("attempt_completed",{outcome:"success",...(socialChallenge?.virtual?{virtual_duel:true}:{social_challenge:true}),hint_uses:hintUsesThisGame,verify_uses:verifyUsesThisGame,auto_marking_used:!!autoUsedThisGame});celebrated=true;attemptEngine.complete();clearInterval(timer);clock();board.classList.add("win");trackAttemptEvent("challenge_completed",{duration_seconds:activeGameSeconds(),assisted:!!attemptEngine.snapshot()?.assistanceUsed});finishSocialChallenge("completed");
}
// #1570: « Mes défis » is one history of the challenges I sent and took up. The two extra
// reads (targeted inbox, taken-up challenges) are made only when the list is opened; the
// boot and focus refreshes keep reading the sent list alone, for the unread badge.
const challengeArchive=createChallengeArchive({storage:localStorage,owner:()=>lumenUser?.id||null});
let challengeHistory=null,historyReads=null,historyFinishedLimit=FINISHED_PAGE;
function renderChallengeHistoryList(){
 const list=document.getElementById("myChallengesList");if(!list||!challengeHistory)return;
 const archivedOpen=!!list.querySelector('.history-archived')?.open;
 list.innerHTML=renderChallengeHistory(challengeHistory,duelContext({canSendFriend:!!lumenUser,finishedLimit:historyFinishedLimit,when:at=>historyWhen(at,{t,locale:contentLocale()})}));
 const archived=list.querySelector('.history-archived');if(archived&&archivedOpen)archived.open=true;
}
function rebuildChallengeHistory(){
 const reads=historyReads?.owner===(lumenUser?.id||null)?historyReads:null;
 challengeHistory=buildChallengeHistory({sent:myChallengeRows,inbox:reads?.inbox||null,played:reads?.played||null,details:receivedDuels,marks:challengeArchive.marks()});
 renderChallengeHistoryList();
 // Without the taken-up reader (older server), a finished targeted duel needs its get (#896), cached.
 for(const id of challengeHistory.missing.slice(0,12)){
  receivedDuels.set(id,'loading');
  challengeClient.get(id).then(data=>{receivedDuels.set(id,data||'error')}).catch(()=>{receivedDuels.set(id,'error')}).finally(()=>{if(!document.getElementById("myChallengesModal")?.hidden)rebuildChallengeHistory()});
 }
}
async function readChallengeHistory(owner){
 const [inbox,played]=await Promise.all([owner?friendsClient.inbox().catch(()=>null):null,challengeClient.played().catch(()=>null)]);
 return {owner,inbox,played};
}
function handleChallengeHistoryAction(event){
 const el=event.target.closest("[data-history-open],[data-history-play],[data-history-archive],[data-history-archive-all],[data-history-restore],[data-history-more]");if(!el)return false;
 const d=el.dataset;
 if(d.historyOpen!==undefined){const entry=challengeHistory?.entries.get(d.historyOpen);if(entry?.openable&&entry.duel)showDuelCard(entry.duel)}
 else if(d.historyPlay)location.href=socialChallengeUrl(d.historyPlay);
 else if(d.historyArchive){challengeArchive.archive(d.historyArchive);rebuildChallengeHistory();document.querySelector('#myChallengesList .history-archived summary')?.focus({preventScroll:true})}
 else if(d.historyArchiveAll!==undefined){challengeArchive.archive(challengeHistory?.unanswered||[]);rebuildChallengeHistory();document.querySelector('#myChallengesList .history-archived summary')?.focus({preventScroll:true})}
 else if(d.historyRestore){challengeArchive.restore(d.historyRestore);rebuildChallengeHistory();document.querySelector('#myChallengesList [data-challenge-id="'+CSS.escape(d.historyRestore)+'"]')?.scrollIntoView({block:"center"})}
 else if(d.historyMore!==undefined){historyFinishedLimit+=FINISHED_PAGE;renderChallengeHistoryList()}
 return true;
}
async function loadMyChallenges({history=false}={}){
 try{
  const owner=lumenUser?.id||null;
  const [rows,reads]=await Promise.all([challengeClient.sent(),history?readChallengeHistory(owner):null]);
  if((lumenUser?.id||null)!==owner)return [];
  const badge=document.getElementById("challengeUnreadBadge");let unread=0;
  myChallengeRows=rows||[];for(const row of myChallengeRows)unread+=Number(row.unread_count)||0;
  if(reads)historyReads=reads;
  rebuildChallengeHistory();
  if(badge){badge.hidden=!unread;badge.textContent=unread||""}
  void refreshFriendsBadge();void renderVirtualDuels();
  return rows||[];
 }catch(e){console.warn("challenge inbox",e);return []}
}
async function openMyChallenges(focusId=null,{duel=false}={}){
 // #925: the pause holds while the list loads, after the previous menu stepped aside.
 const loaded=menuPause.hold();let rows;
 historyFinishedLimit=FINISHED_PAGE;
 try{rows=await loadMyChallenges({history:true});document.getElementById("myChallengesModal").hidden=false}finally{loaded()}
 // #896/#1570: a result notification opens the latest finished duel of that challenge.
 const latest=focusId?(challengeHistory?.finished||[]).findIndex(e=>e.challengeId===focusId&&e.openable):-1;
 if(latest>=historyFinishedLimit){historyFinishedLimit=Math.ceil((latest+1)/FINISHED_PAGE)*FINISHED_PAGE;renderChallengeHistoryList()}
 if(focusId)document.querySelector('#myChallengesList [data-challenge-id="'+CSS.escape(focusId)+'"]')?.scrollIntoView({block:"center"});
 if(duel&&latest>=0)showDuelCard(challengeHistory.finished[latest].duel);
 const unread=(rows||[]).filter(r=>Number(r.unread_count)>0);for(const row of unread)await challengeClient.markRead(row.challenge_id);
 if(unread.length)loadMyChallenges();
}
async function bootstrapSocialChallenge(){
 const duelId=virtualDuelId(location.search),id=duelId??new URL(location.href).searchParams.get("challenge");if(!id)return true;
 try{
  const api=duelId?virtualDuels:challengeClient,loaded=await api.get(id);if(!loaded)throw new Error("not_found");
  // #1547: a training duel has its own attempt slot, tied to the signed-in account.
  if(loaded.virtual)loaded.attemptOwner=lumenUser?.id??(await lumenSupabase?.auth?.getSession?.())?.data?.session?.user?.id;
  if(loaded.virtual&&!loaded.attemptOwner)throw new Error("account_required");
  socialChallenge=loaded;
  const quest=resolveChallengeQuest(socialChallenge);canonicalActiveQuest=quest.legacyIndex===null?quest:null;
  levelIndex=legacyIndexForActiveChallenge(socialChallenge);replayMode=false;
  if(challengeAttemptClosed(socialChallenge.participant_status)){init();showSocialChallengeResult(socialChallenge);return false}
  const intro=document.getElementById("challengeIntro"),copy=document.getElementById("challengeIntroCopy"),startButton=document.getElementById("challengeStart");
  // #888: an attempt already started never restarts from a blank clock.
  const loadedAt=Date.now(),local=attemptEngine.peek();
  const plan=challengeResumePlan({participantStatus:socialChallenge.participant_status,participantStartedAt:socialChallenge.participant_started_at,serverNow:socialChallenge.server_now,localAttempt:local?.mode==='challenge'&&local.challengeId===id});
  let text=t('challengeIntro.copy',{name:socialChallenge.sender_display_name,quest:quest.ordinal});
  if(socialChallenge.virtual)text=t('playerCard.duelIntro',{name:socialChallenge.sender_display_name,quest:quest.ordinal,time:formatDuration(socialChallenge.source_duration_seconds)});
  else if(socialChallenge.source_first_play===false)text+=" "+t('challengeIntro.replay');
  startButton.hidden=false;startButton.textContent=t(plan.kind==='fresh'?'challengeIntro.start':'challengeIntro.resume');
  if(plan.kind==='elapsed')text+=" "+t('challengeIntro.elapsed',{time:formatDuration(Math.floor(plan.elapsedMs/1000))});
  if(plan.kind==='blocked'){text+=" "+t('challengeIntro.blocked');startButton.hidden=true}
  // The companion's time is known from the start: the note about a hidden time is not for it.
  const note=intro.querySelector('.social-note');if(note)note.hidden=!!duelId;
  copy.textContent=text;intro.hidden=false;
  // A first visit through a challenge link explains the rules before the one-shot starts.
  const rules=document.getElementById("challengeRules");if(rules){rules.hidden=tutorialCompletedProof();document.getElementById("challengeRulesOpen").onclick=()=>document.getElementById("tutorialHelp")?.click()}
  return await new Promise(resolve=>{document.getElementById("challengeStart").onclick=async()=>{const name=duelId||await askChallengeName();if(!name)return;try{if(plan.kind==='elapsed')challengeResumeElapsedMs=plan.elapsedMs+Math.max(0,Date.now()-loadedAt);const previouslyPlayed=questIsCompleted(lumenProgress,quest.id);await api.start(id,previouslyPlayed,socialChallenge.grid_revision??0);intro.hidden=true;trackAttemptEvent("challenge_started",{previously_played:previouslyPlayed});resolve(true)}catch(e){console.warn("challenge start",e);showRewardToast("Impossible de démarrer le défi")}};document.getElementById("challengeLeave").onclick=()=>{location.href=location.pathname}});
 }catch(e){console.warn("challenge load",e);showRewardToast(t('challengeIntro.unavailable'));socialChallenge=null;return true}
}

const COLORS=["#efb37e","#91b5ed","#b4a0db","#a9d692","#ff8267","#ddd9d2","#e5ef83","#bdb6a0","#a9d7d3"];
const TERRITORY_COLORS=["#46c7e8","#6d8fe8","#8b70d7","#49b49b","#d38a54","#b55f86","#67a6bf","#7e9c69","#a8875b"];
let n=6,puz,state,hist=[],start,timer,last={},hi=null,proofs={},hintStage=0,hintFocus=null,celebrated=false,hintUsesThisGame=0,mistakesThisGame=0,verifyUsesThisGame=0,verifyPending=null,autoUsedThisGame=false,replayMode=false,levelIndex=Math.min(sequentialSolvedCount,campaignQuestCount()-1),learningReplayReturn=null,endgamePending=false,adventurePending=null;
let socialChallenge=null,lastChallengeOffer=null,pendingChallengeUrl="",pendingChallengeId=null,challengeResumeElapsedMs=0;

// #882 Défi du jour. A daily run is an isolated challenge run (socialChallenge
// with daily:true): it inherits every campaign/ranking/learning guard of #18.
// Only the intro, the server submission and the official clock differ.
const dailyClient=createDailyClient(lumenSupabase),DAILY_PENDING_KEY='lumenDailyPendingV1';
// Recette +851 (PR #1111): the Défis dot follows the same official completion as the
// Défis screen. A day board already read there (my_run finished or abandoned, never a
// training) marks today as done for this account; no extra request.
{const readBoard=dailyClient.board;dailyClient.board=day=>{const owner=lumenUser?.id;return readBoard(day).then(board=>{noteOfficialDaily(board,owner);return board})}}
const dailyGuest=createDailyGuestClient(lumenSupabase,{storage:localStorage,locks:navigator.locks,crypto:window.crypto});
let claimingDailyGuest=false;
let dailyGuestEmailDay=null;
const DAILY_GUEST_SIGNUP='lumenDailyGuestSignupV1';
if(!previewDay){
 const url=new URL(location.href), day=url.searchParams.get('daily_signup');
 if(day&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&url.searchParams.has('lumen_confirm')&&url.searchParams.get('type')==='signup'){
  try{localStorage.setItem(DAILY_GUEST_SIGNUP,day)}catch{}
  url.searchParams.delete('daily_signup');
  history.replaceState(history.state,'',url.pathname+url.search+url.hash);
 }
}
function beginGuestDaily(challenge=socialChallenge){
 if(!challenge?.guestEligible||challenge.forfeited)return Promise.resolve(null);
 return challenge.guestRun??=(dailyGuest.begin(challenge.day).then(result=>{
  if(result?.status==='rollover'&&challenge===socialChallenge)location.reload();
  return result;
 }).catch(()=>null));
}
async function recordGuestDailyEvent(action,columns=null,challenge=socialChallenge){
 if(!challenge?.guestEligible||challenge.forfeited)return null;
 if((await beginGuestDaily(challenge))?.status!=='started')return null;
 return dailyGuest.event(challenge.day,action,columns);
}
function guestDailyAssistance(kind,apply){
 const challenge=socialChallenge;
 if(!challenge?.guestEligible||challenge.forfeited)return false;
 if(challenge.assistancePending)return true;
 if(!ensureAttemptStarted())return true;
 challenge.assistancePending=true;
 const applyIfCurrent=()=>{if(challenge===socialChallenge&&!celebrated)apply()};
 void recordGuestDailyEvent(kind,null,challenge).then(result=>{
  if(result?.status!=='started'){challenge.forfeited=true;dailyGuest.forfeit(challenge.day)}
  applyIfCurrent();
 }).catch(()=>{
  challenge.forfeited=true;
  try{dailyGuest.forfeit(challenge.day)}catch{}
  applyIfCurrent();
 }).finally(()=>{challenge.assistancePending=false});
 return true;
}
function guestDailyClock(action){
 const challenge=socialChallenge;
 if(!challenge?.guestEligible||challenge.forfeited)return;
 void recordGuestDailyEvent(action,null,challenge).catch(()=>{
  // Without an acknowledged pause/resume, the locally displayed time may not
  // match the verified run. Keep the board available and avoid claiming it.
  challenge.forfeited=true;
  try{dailyGuest.forfeit(challenge.day)}catch{}
 });
}
async function retryGuestClaims(){
 const owner=lumenUser?.id;
 if(!owner||!cloudProfileReady||authSessionPending||claimingDailyGuest||previewDay)return;
 const isCurrent=()=>lumenUser?.id===owner&&!authSessionPending&&cloudProfileReady;
 claimingDailyGuest=true;
 try{
  const bound=localStorage.getItem(DAILY_GUEST_SIGNUP);
  const requested=dailyGuest.requestedClaims();
  const days=bound?[...new Set([...requested,bound])].sort():requested;
  for(const day of days){
   let run=await dailyGuest.claim(day,owner,isCurrent);
   if(!run&&day===bound&&isCurrent())run=await dailyGuest.claimBound(day);
   if(!isCurrent())return;
   if(day===bound&&run)localStorage.removeItem(DAILY_GUEST_SIGNUP);
   if(run?.status==='completed'){
    const board=await dailyClient.board(day).catch(()=>null);
    if(isCurrent())showDailyResult({run,board});
   }else if(run)showRewardToast(t(run.status==='already_played'?'daily.discoveryAlreadyPlayed':'daily.discoveryUnavailable'));
  }
 }catch{
  // The request and account binding remain available for reconnection or
  // nickname completion.
 }finally{claimingDailyGuest=false}
}
// #1323: one scheduler for the daily pop-ups (daily-popups.js). The morning recap (V2)
// goes first; the recap or Monday closure follows once it is settled or closed.
let nativeUpdate=null;let dailyPopups=null,storeReview=null,victoryCelebrationOver=false;
// #1369: the Play review request also waits for the same free Mon ciel, after the daily pop-ups.
const checkDailyPopups=()=>{void dailyPopups?.check();storeReview?.check()};
let dailyBannerTimer=null,dailyEntryRequest=0,dailyEntryTimer=null;
// Measurement reuses the existing app_opened envelope (no new event name, no
// new collection): surface=daily + daily_action. Disabled collection stays off.
function trackDaily(action,extra={}){return trackLumenEvent('app_opened',null,{surface:'daily',daily_action:action,...extra})}
const dailyLocale=()=>localePreference?.locale??'fr';
// #1353: the decor of an official day (weekly theme or day edition), cosmetic only, and
// any failure means no decor. During a seasonal event (the Advent, 1–24 December) its
// title and look stay: the week's decor only dresses the bar of the game (`skin`), never
// the result card nor its victory (`resultSkin`).
let dailySkinCache=null;
function dailySkinOf(day){
 const locale=dailyLocale(),key=day+'|'+locale;
 if(dailySkinCache?.key===key)return dailySkinCache.value;
 let value={skin:null,skinPeriod:'',resultSkin:null};
 try{
  const skin=dailySkin(day),seasonal=!!dailyPresentation(day,locale).event;
  if(skin){const named={...skin,name:t(skin.nameKey)};value={skin:named,skinPeriod:dailySkinPeriod(skin,locale),resultSkin:seasonal?null:named}}
 }catch{}
 dailySkinCache={key,value};
 return value;
}
const dailyDate=day=>formatDailyDate(day,dailyLocale());
const dailyDuration=ms=>formatRemaining(ms,t);
function dailyUrl(training=false,archive=null,catchup=null){const u=new URL(location.origin+location.pathname);u.searchParams.set('daily','1');if(training)u.searchParams.set('training','1');if(archive)u.searchParams.set('archive',archive);if(catchup)u.searchParams.set('catchup',catchup);u.searchParams.set('dailyScope','v2');return u.toString()}
// #1003: one lumen_daily_today read per account and day (Free-first). The memo
// lasts until the server's closing time, or 6 h while the challenge is closed.
let dailyTodayMemo=null;
// The current Paris day by the server's clock, as last read: a device a little early or
// late at midnight, or in another time zone, agrees with the challenge it was given.
let dailyClockSkew=0;
const dailyClockDay=()=>parisDay(Date.now()+dailyClockSkew);
// The challenge shown is current until the closing time the server gave with it.
let dailyQuestUntil=0;
const dailyTodayFresh=()=>!!dailyQuestToday&&Date.now()<dailyQuestUntil;
let dailyDiscoveryFailed=false;
const dailyDiscoveryRetry=createRetryDelays(DISCOVERY_RETRY_MS);
function discoverDailyToday(owner){
 const now=Date.now();
 // An open challenge is the same for every account; a closed answer is re-read
 // after sign-in because a preview capability may open it for that account.
 if(dailyTodayMemo&&now<dailyTodayMemo.until&&(dailyTodayMemo.owner===owner||dailyTodayMemo.open||!dailyTodayMemo.settled))return dailyTodayMemo.promise;
 const promise=withTimeout(dailyClient.discover());
 const memo={owner,promise,until:now+6*3600e3};dailyTodayMemo=memo;
 promise.then(today=>{
  memo.settled=true;
  const serverNow=Date.parse(today?.server_now);
  if(Number.isFinite(serverNow)&&Date.now()-now<DAILY_READ_TIMEOUT_MS)dailyClockSkew=serverNow-now;
  const closesAt=today?.closes_at??(today?.day?dailyBounds(today.day).closesAt:null);
  const left=Date.parse(closesAt)-serverNow;
  if(Number.isFinite(left))memo.until=now+(left<=0?60_000:today.enabled?left:Math.min(left,6*3600e3));
  if(today?.enabled&&left>0){memo.open=true;rememberDailyToday(today)}
 },()=>{if(dailyTodayMemo===memo)dailyTodayMemo=null});
 return promise;
}
// #1015: entering the daily reloads the page. An OPEN challenge is the same for
// every account until its server closing time, so the answer just read in Mon
// ciel / Social is reused for this tab (sessionStorage) instead of a sequential
// lumen_daily_today before the board. The server stays the judge: begin/finish
// check the day, and a closed, expired or missing entry falls back to the RPC.
// Only an explicit hand-off (a tap on the chip / Mon ciel / Social entry less than
// 30 s ago, consumed once) may reuse it; any other load reads the server.
const DAILY_TODAY_KEY='lumenDailyTodayV1',DAILY_HANDOFF_KEY='lumenDailyHandoffV1',DAILY_TODAY_MARGIN_MS=60000,DAILY_HANDOFF_MS=30000;
function handOffDaily(training=false,archive=null){
 v2Rankings?.close();
 if(previewDay){location.reload();return}
 try{sessionStorage.setItem(DAILY_HANDOFF_KEY,String(Date.now()))}catch{}
 // #1015 (recette 24/11 : 5-6 s par sens) : recharger la page relançait toute
 // l'hydratation cloud (4-5 RPC de 1 à 2,5 s sur mobile). Le défi s'ouvre désormais
 // dans la page, avec la session et le profil déjà vérifiés. Déjà dans un défi :
 // le chemin historique (rechargement) est conservé.
 if(socialChallenge||qaActive||typeof history?.pushState!=='function'){location.href=dailyUrl(training,archive);return}
 void enterDailyInPage(training,archive);
}
let dailyTransition=false;
let suspendedV2Daily=null;
function suspendV2Daily(){
 if(!socialChallenge?.daily)return;
 pauseGameClock();
 suspendedV2Daily={challenge:socialChallenge,quest:canonicalActiveQuest,index:levelIndex};
 exitDailyMode();restoreCanonicalCampaignAttempt();init();refreshJourney();
}
async function openV2Daily(training=false,day=dailyQuestToday?.day,catchup=false){
 v2Rankings?.conceal();
 if(socialChallenge?.daily){
  if(socialChallenge.day===day&&socialChallenge.training===training&&!!socialChallenge.catchup===catchup){updateAttemptUI();return}
  suspendV2Daily();
 }
 pauseGameClock();menuPause?.release?.();pauseGameClock();
 if(suspendedV2Daily&&suspendedV2Daily.challenge.attemptOwner!==lumenUser?.id)suspendedV2Daily=null;
 if(suspendedV2Daily?.challenge.day===day&&suspendedV2Daily.challenge.training===training&&!!suspendedV2Daily.challenge.catchup===catchup){
  const saved=suspendedV2Daily;suspendedV2Daily=null;
  socialChallenge=saved.challenge;canonicalActiveQuest=saved.quest;levelIndex=saved.index;
  document.body.classList.add('daily-mode');init();renderDailyBanner();refreshJourney();v2Shell.render();return;
 }
 const url=catchup?dailyUrl(false,null,day):dailyUrl(training,day&&day!==dailyQuestToday?.day?day:null);
 history.pushState({lumenDaily:true},'',url);
 // #1015/#1115: hand the challenge just read by Défis to the daily, as the V1 entry does,
 // so a fresh lumen_daily_today is reused instead of read again.
 try{sessionStorage.setItem(DAILY_HANDOFF_KEY,String(Date.now()))}catch{}
 try{
  const entered=await bootstrapDailyChallenge();
  if(entered&&socialChallenge?.daily){init();renderDailyBanner();refreshJourney();v2Shell.render();return}
 }catch{showRewardToast(t('daily.submitError'))}
 if(socialChallenge?.daily)exitDailyMode();
 restoreCanonicalCampaignAttempt();init();ensureV2Competition().open({preserve:true});
}
function returnV2DailyResult({preserve=false,victory=false}={}){
 const day=socialChallenge?.daily?socialChallenge.day:null,today=!!day&&!socialChallenge.training&&!socialChallenge.catchup;
 if(today)rememberDailyDone(day);
 exitDailyMode();restoreCanonicalCampaignAttempt();init();refreshJourney();
 renderDailyChip(dailyQuestToday,lumenUser?.id);
 suspendedV2Daily=null;
 ensureV2Competition().invalidate();
 ensureV2Competition().open({preserve,day:preserve?null:day});
 // #1353: an official victory on a day with a decor gets its short animation over Défis.
 if(victory&&day){dailySkinVictory?.clear();dailySkinVictory=playDailySkinVictory(document.getElementById('v2Competition'),dailySkinOf(day).resultSkin,{document})}
 if(victory&&today)reminderInvite?.afterDaily();
}
async function enterDailyInPage(training=false,archive=null){
 if(dailyTransition)return;
 dailyTransition=true;
 try{
  pauseGameClock();menuPause?.release?.();pauseGameClock();clearInterval(timer);
  const map=document.getElementById('mapModal');if(map&&!map.hidden){map.hidden=true;map.dataset.advanceOnClose=''}
  history.pushState({lumenDaily:true},'',dailyUrl(training,archive));
  const entered=await bootstrapDailyChallenge();
  if(entered&&socialChallenge?.daily){restoreCanonicalCampaignAttempt();init();void refreshDailyEntry();void retryPendingDaily();refreshJourney();return}
  // Unavailable or left from the intro: back to the campaign as a fresh boot would.
  if(socialChallenge?.daily)exitDailyMode();else stripDailyUrl();
  resumeCampaignAfterDaily();
 }catch{if(socialChallenge?.daily)exitDailyMode();else stripDailyUrl();resumeCampaignAfterDaily();showRewardToast(t('v2.compAttemptSaveError'))}finally{dailyTransition=false}
}
function stripDailyUrl(){
 const url=new URL(location.href);for(const key of ['daily','dailyLink','training','sky','archive','catchup','dailyScope'])url.searchParams.delete(key);
 history.replaceState(null,'',url.pathname+url.search+url.hash);
}
// Leaves the daily mode exactly as the page restart used to: no daily state,
// campaign quest chosen from progress, the stored attempt left to restore().
function exitDailyMode(){
 for(const id of ['dailyIntro','dailyResultModal','dailyWeekModal']){const el=document.getElementById(id);if(el)el.hidden=true}
 dailyCelebration?.clear();dailySkinVictory?.clear();
 clearInterval(dailyBannerTimer);dailyBannerTimer=null;
 const banner=document.getElementById('dailyBanner');if(banner)banner.hidden=true;
 document.body.classList.remove('daily-mode');
 socialChallenge=null;canonicalActiveQuest=null;replayMode=false;challengeResumeElapsedMs=0;
 levelIndex=currentQuestPosition();
 stripDailyUrl();
}
function resumeCampaignAfterDaily(){
 restoreCanonicalCampaignAttempt();init();resumeHydratedCampaignSelection();
 void refreshDailyEntry();refreshJourney();
}
function leaveDailyToSky(){
 if(!socialChallenge?.daily){openJourneyMap(true);return}
 exitDailyMode();resumeCampaignAfterDaily();openJourneyMap(true);
}
// Android/browser back from an in-page daily: leave it like the former page did.
addEventListener('popstate',()=>{
 const inDailyUrl=new URL(location.href).searchParams.has('daily');
 if(inDailyUrl&&!socialChallenge?.daily){location.reload();return}
 if(inDailyUrl||!socialChallenge?.daily)return;
 const intro=document.getElementById('dailyIntro');
 if(intro&&!intro.hidden){document.getElementById('dailyLeave')?.click();return}
 exitDailyMode();resumeCampaignAfterDaily();
});
function rememberDailyToday(today){try{sessionStorage.setItem(DAILY_TODAY_KEY,JSON.stringify({today,receivedAt:Date.now()}))}catch{}}
function cachedDailyToday(){
 try{
  const handoff=Date.now()-Number(sessionStorage.getItem(DAILY_HANDOFF_KEY));sessionStorage.removeItem(DAILY_HANDOFF_KEY);
  if(!(handoff>=0&&handoff<DAILY_HANDOFF_MS))return null;
  const cached=JSON.parse(sessionStorage.getItem(DAILY_TODAY_KEY)||'null'),today=cached?.today,age=Date.now()-Number(cached?.receivedAt);
  if(!today?.enabled||!today.quest_id||!today.day||!(age>=0))return null;
  const serverNow=Date.parse(today.server_now)+age;
  if(!(Date.parse(today.closes_at)-serverNow>DAILY_TODAY_MARGIN_MS))return null;
  return {...today,server_now:new Date(serverNow).toISOString()};
 }catch{return null}
}
function seedDailyToday(today){
 const left=Date.parse(today?.closes_at)-Date.parse(today?.server_now);
 if(today?.enabled&&left>0)dailyTodayMemo={owner:lumenUser?.id,promise:Promise.resolve(today),until:Date.now()+left,open:true,settled:true};
}
// Local-only player state for the header chip: no extra RPC. The official run
// itself stays server-owned; this only avoids inviting a finished player again.
const DAILY_DONE_KEY='lumenDailyDoneV1';
function dailyChipState(day,owner){
 try{const done=JSON.parse(localStorage.getItem(DAILY_DONE_KEY)||'null');if(done?.day===day&&done?.owner===(owner||'guest'))return 'done'}catch{}
 const pending=readPendingDaily();if(pending?.day===day)return 'done';
 return 'open';
}
function rememberDailyDone(day){
 try{if(day)localStorage.setItem(DAILY_DONE_KEY,JSON.stringify({day,owner:lumenUser?.id||'guest'}))}catch{}
 // The header chip and the V2 Défis dot read the chip state: update it at once.
 if(day&&dailyQuestToday?.day===day)renderDailyChip(dailyQuestToday,lumenUser?.id);
}
function noteOfficialDaily(board,owner){
 const day=board?.day;
 if(!day||!owner||owner!==lumenUser?.id||day!==dailyQuestToday?.day)return;
 if(['completed','abandoned'].includes(board?.my_run?.status)&&dailyChipState(day,owner)!=='done')rememberDailyDone(day);
}
// Today's challenge as last read (memoized lumen_daily_today): the V2 Défis dot and
// entry use it. #1115 lot 3: the V1 quest banner (#1049) is gone with the V1 interface.
let dailyQuestToday=null;
let dailyEntry=null;
function renderDailyChip(today,owner){
 if(today?.day){
  const server=Date.parse(today.server_now);if(Number.isFinite(server))seasonalClockOffset=server-Date.now();
  refreshSeasonalSkin(today.day);
 }
 // #1115 lot 7: no V1 header chip; the state feeds the Défis dot (D29) and the Jouer home.
 const enabled=!!today?.enabled&&!socialChallenge;
 if(!enabled){dailyEntry=null;v2Shell.render();return}
 const state=dailyChipState(today.day,owner);
 dailyEntry={hidden:false,state,day:today.day,label:t(state==='done'?'daily.chipDoneLabel':'daily.chipOpenLabel',{date:dailyDate(today.day)})};
 v2Shell.render();
}
// force=false: an ordinary event never shortens the delay after a failed read.
function refreshDailyDiscoveryIfVisible({force=true}={}){
 if(!force&&dailyDiscoveryFailed)return;
 if(document.visibilityState==='visible'&&navigator.onLine!==false)return refreshDailyEntry();
}
// #1323: back in front (or back online), today's challenge is checked, then the pop-ups.
function dailyForeground(){
 if(document.visibilityState!=='visible'||navigator.onLine===false)return;
 dailyDiscoveryRetry.reset();
 if(dailyPopups)void dailyPopups.foreground();else void refreshDailyEntry();
}
document.addEventListener('visibilitychange',dailyForeground);
window.addEventListener('pageshow',event=>{if(event.persisted)dailyForeground()});
window.addEventListener('online',dailyForeground);
window.addEventListener('focus',checkDailyPopups);
async function refreshDailyEntry(){
 clearTimeout(dailyEntryTimer);dailyEntryTimer=null;
 const entry=document.getElementById('openDaily'),week=document.getElementById('openDailyWeek');
 const request=++dailyEntryRequest,owner=lumenUser?.id;
 if(!entry||socialChallenge)return;
 const current=()=>request===dailyEntryRequest&&owner===lumenUser?.id&&!socialChallenge;
 entry.onclick=()=>handOffDaily();
 try{
  const today=await discoverDailyToday(owner);
  if(!current())return;
  entry.hidden=!today?.enabled;
  // #898/#1003: the same « already played » state in the header chip, Mon ciel and
  // Social (which mirrors this text); no extra read, the daily screen stays the judge.
  if(today?.enabled)document.getElementById('dailyEntryState').textContent=dailyChipState(today.day,owner)==='done'
   ?t('daily.entryDone',{date:dailyDate(today.day)})
   :t('daily.entryDate',{date:dailyDate(today.day),duration:dailyDuration(Date.parse(today.closes_at)-Date.parse(today.server_now))});
  if(week){week.hidden=!today?.enabled||!lumenUser;week.onclick=()=>openDailyWeek(today.day,'quests')}
  renderDailyChip(today,owner);
  dailyQuestToday=today;dailyQuestUntil=dailyTodayMemo?.until??0;dailyDiscoveryFailed=false;dailyDiscoveryRetry.reset();
  void dailyPopups?.decide();
 }catch{if(current()){entry.hidden=true;if(week)week.hidden=true;renderDailyChip(null,owner);dailyQuestToday=null;dailyDiscoveryFailed=true}}
 finally{
  if(current()){
   // One second past the closing time: asked at the very edge, the server would still
   // answer with the closing day and a second read would be needed.
   const expiry=dailyTodayMemo?dailyTodayMemo.until+1_000:Date.now()+dailyDiscoveryRetry.next();
   dailyEntryTimer=setTimeout(()=>refreshDailyDiscoveryIfVisible(),Math.max(1_000,expiry-Date.now()));
  }
 }
}
function renderDailyBanner(){
 if(socialChallenge?.daily)refreshSeasonalSkin(socialChallenge.day);
 const banner=document.getElementById('dailyBanner');if(!banner||!socialChallenge?.daily)return;
 banner.hidden=false;
 const presentation=dailyPresentation(socialChallenge.day,contentLocale());
 document.getElementById('dailyBannerDate').textContent=presentation.dayLabel||dailyDate(socialChallenge.day);
 const left=Date.parse(socialChallenge.closes_at)-Date.now()-(socialChallenge.clockSkewMs||0);
 const direct=socialChallenge.discovery;
 document.getElementById('dailyBannerMeta').textContent=direct?'':socialChallenge.training?t('daily.trainingBanner'):t('daily.officialBanner',{duration:dailyDuration(left)});
 const help=document.getElementById('dailyDiscoveryHelp');help.hidden=!direct;
 help.onclick=()=>document.getElementById('tutorialHelp').click();
}
function showDailyBoardTab(board,scope,track=true){
 if(track)trackDaily('board_viewed',{daily_day:board?.day||socialChallenge?.day||null,board_scope:scope,board_final:!!board?.final});
 for(const [id,tab] of [['dailyTabGeneral','general'],['dailyTabFriends','friends']]){const b=document.getElementById(id);b.setAttribute('aria-selected',String(tab===scope))}
 document.getElementById('dailyBoardPanel').innerHTML=renderDailyBoard(board?.[scope],{scope,formatDuration,t});
 mountCompetitionList(document.getElementById('dailyBoardPanel'),{p_kind:'daily',p_day:board?.day||socialChallenge?.day,p_scope:scope});
}
let dailyCelebration=null,dailySkinVictory=null;
function showDailyResult({run=null,board=null,training=false,pending=false,official=null,offerReminders=false,discovery=false,victory=false,guestRun=null,guestPending=false}={}){
 if(!training&&(pending||['completed','abandoned'].includes(run?.status)))rememberDailyDone(run?.day||socialChallenge?.day);
 const modal=document.getElementById('dailyResultModal'),note=document.getElementById('dailyResultNote');
 const status=run?.status,score=run?.score??guestRun?.score??official;
 const resultDay=guestRun?.day??run?.day??socialChallenge?.day??seasonalDay;
 const presentation=dailyPresentation(resultDay,contentLocale());
 const adventGuest=discovery&&!!presentation.event&&(victory||guestPending||guestRun?.status==='completed');
 modal.classList.toggle('is-advent-guest',adventGuest);
 const decor=dailySkinOf(resultDay),resultCard=modal.querySelector('.daily-card-theme');
 applyDailySkinResult(resultCard,decor.resultSkin,{document,period:decor.skinPeriod});
 document.getElementById('dailyResultTitle').textContent=t(discovery?'daily.discoveryVictory':training?'daily.trainingComplete':status==='abandoned'?'daily.abandoned':'daily.complete');
 document.getElementById('dailyResultTitle').title=status==='completed'?dailyPresentation(run?.day??socialChallenge?.day??seasonalDay,contentLocale()).celebration:'';
 document.getElementById('dailyResultTime').textContent=status==='abandoned'?t('daily.unranked'):score!=null?formatDuration(score):'';
 const adventDate=document.getElementById('dailyAdventDate'),timeLabel=document.getElementById('dailyAdventTimeLabel'),facebookHelp=document.getElementById('dailyFacebookHelp');
 document.getElementById('dailyAdventBrand').hidden=!adventGuest;
 adventDate.hidden=timeLabel.hidden=facebookHelp.hidden=!adventGuest;
 note.hidden=adventGuest;
 modal.querySelector('.daily-trophy').textContent=adventGuest?'✦':'🏆';
 if(adventGuest){
  document.querySelector('#dailyAdventBrand span').textContent=document.querySelector('.lumen-brand').textContent;
  document.getElementById('dailyResultTitle').textContent=t('daily.adventVictory');
  adventDate.textContent=presentation.title+' · '+dailyDate(resultDay);
  timeLabel.textContent=t('daily.adventTime');facebookHelp.textContent=t('daily.adventFacebookHelp');
 }
 const claimable=discovery&&(!!previewDay||guestRun?.status==='completed');
 note.textContent=discovery?t(claimable?'daily.discoverySave':guestPending?'daily.pendingNote':'daily.discoveryUnavailable'):training?t('daily.trainingNote'):pending?t('daily.pendingNote'):status==='completed'?t('daily.officialNote'):'';
 const signup=document.getElementById('dailyDiscoverySignup'),login=document.getElementById('dailyDiscoveryLogin');
 signup.hidden=login.hidden=adventGuest||!claimable;
 const requestAccount=mode=>{
  try{
   if(previewDay||dailyGuest.requestClaim(guestRun.day)){
    dailyGuestEmailDay=guestRun?.day??null;
    openAccountFrom('daily',mode);
   }
  }
  catch{showRewardToast(t('daily.submitError'))}
 };
 signup.onclick=()=>requestAccount('signup');login.onclick=()=>requestAccount('login');
 const boards=document.getElementById('dailyBoards');boards.hidden=!board;
 // Jouer V2 home: keep the place just shown for this day (never computed locally).
 {const rank=board?.general?.me?.rank??board?.general?.top?.find?.(row=>row?.mine)?.rank;
  if(!training&&!discovery&&Number.isInteger(rank)&&rank>0)rememberDailyMark(DAILY_RANK_KEY,run?.day||board?.day||socialChallenge?.day,{rank})}
 if(board){showDailyBoardTab(board,'general',false);document.getElementById('dailyTabGeneral').onclick=()=>showDailyBoardTab(board,'general');document.getElementById('dailyTabFriends').onclick=()=>showDailyBoardTab(board,'friends')}
 const closes=Date.parse(board?.closes_at||socialChallenge?.closes_at||'');
 document.getElementById('dailyNext').textContent=Number.isFinite(closes)?t('daily.nextChallenge',{duration:dailyDuration(closes-Date.now())}):'';
 if(adventGuest){
  const next=addDays(resultDay,1),number=Math.round((Date.parse(next)-Date.parse(presentation.event.start))/864e5)+1;
  document.getElementById('dailyNext').textContent=t(next<presentation.event.end?'daily.adventTomorrow':'daily.adventLast',{number});
 }
 document.getElementById('dailyRetrySubmit').hidden=!(pending||guestPending);
 document.getElementById('dailyTrainAgain').hidden=discovery||pending||(!training&&!['completed','abandoned'].includes(status));
 document.getElementById('dailyTrainAgain').onclick=()=>handOffDaily(true);
 // #1013: the end of the Défi du jour leads to Mon ciel (the same daily for
 // everyone: no daily-specific share), never to a campaign grid.
 const continueButton=document.getElementById('dailyContinue');
 continueButton.textContent=t(adventGuest?'daily.adventContinue':claimable?'daily.discoveryLater':'daily.mySky');
 continueButton.onclick=adventGuest?()=>{if(!previewDay)window.open('https://lumen.nopuna.fr/','_blank','noopener,noreferrer')}:()=>leaveDailyToSky();
 document.getElementById('dailyRetrySubmit').onclick=()=>guestPending?retryGuestFinish(socialChallenge?.day,true):retryPendingDaily(true);
 const weekButton=document.getElementById('dailyWeekFromResult');weekButton.hidden=training||pending||!lumenUser;weekButton.onclick=()=>v2Shell.active()?openChallengesAt(socialChallenge?.day||board?.day,{weekly:true}):openDailyWeek(socialChallenge?.day||board?.day,'result');
 if(board)trackDaily('board_viewed',{daily_day:board.day||socialChallenge?.day||null,board_scope:'general',board_final:!!board.final});
 void dailyPushSettings?.presentResult(offerReminders&&status==='completed'&&!modulePauses.isPaused('notifications'));
 modal.hidden=false;(signup.hidden?continueButton:signup).focus({preventScroll:true});
 if(victory){
  const season=dailyPresentation(run?.day??socialChallenge?.day??seasonalDay,contentLocale()).event;
  const config=season?{...CELEBRATION_CONFIG,special:{extraParticles:12,palette:season.skin.celebrationColors}}:CELEBRATION_CONFIG;
  dailyCelebration?.clear();dailyCelebration=createCelebration(resultCard,{config});
  dailyCelebration.start({level:2,special:season?.id});
  // #1353: the decor adds its own short animation (none when animations are reduced).
  dailySkinVictory?.clear();dailySkinVictory=playDailySkinVictory(resultCard,decor.resultSkin,{document});
  victorySound();
 }
}
// « Ta semaine dans les étoiles »: own days only, past weeks navigable.
let dailyWeekRequest=0;
// #1015 history: one board read per explicit tap on a day; a final (frozen)
// board never changes, so it is kept for the session and never re-read.
const dailyFinalBoards=new Map();let dailyDayRequest=0;
function closeDailyDay(){
 dailyDayRequest++;
 const box=document.getElementById('dailyWeekBoard');if(box)box.hidden=true;
 document.getElementById('dailyWeekModal')?.classList.remove('showing-day');
 for(const b of document.querySelectorAll('#dailyWeekBody [data-daily-day],#dailyWeekRanking'))b.setAttribute('aria-pressed','false');
}
async function openDailyDay(day,button,weekly=false){
 if(button?.getAttribute('aria-pressed')==='true'){closeDailyDay();return}
 closeDailyDay();button?.setAttribute('aria-pressed','true');
 for(const id of ['dailyWeekTabGeneral','dailyWeekTabFriends'])document.getElementById(id).hidden=false;
 const owner=lumenUser?.id,cacheKey=owner+':'+(weekly?'week:':'day:')+day;
 const request=++dailyDayRequest,box=document.getElementById('dailyWeekBoard'),panel=document.getElementById('dailyWeekBoardPanel'),status=document.getElementById('dailyWeekStatus');
 document.getElementById('dailyWeekBoardTitle').textContent=weekly?t('daily.weekRanking'):t('daily.dayBoardTitle',{date:dailyDate(day)});
 document.getElementById('dailyWeekModal').classList.add('showing-day');box.hidden=false;panel.innerHTML='';status.textContent=t('daily.load');
 try{
  const board=dailyFinalBoards.get(cacheKey)||await (weekly?dailyClient.weekBoard(day):dailyClient.board(day));
  if(request!==dailyDayRequest||owner!==lumenUser?.id)return;
  if(board?.final)dailyFinalBoards.set(cacheKey,board);
  status.textContent='';
  const show=scope=>{for(const [id,tab] of [['dailyWeekTabGeneral','general'],['dailyWeekTabFriends','friends']])document.getElementById(id).setAttribute('aria-selected',String(tab===scope));panel.innerHTML=weekly&&!board?.final?'<p class="daily-week-state">'+escapeSocialHtml(t('daily.weekPending'))+'</p>':renderDailyBoard(board?.[scope],{scope,formatDuration,t,weekly})+(board?.final?'':'<p class="daily-week-state">'+escapeSocialHtml(t('daily.provisional'))+'</p>')};
  const appendReplay=()=>{
   if(!weekly&&dailyWeekToday&&day<dailyWeekToday&&premiumSurfaceVisible({state:commerce.state,feature:'archives',activated:true})){
    const replay=document.createElement('button');replay.type='button';replay.className='daily-archive-replay';replay.textContent=t('premium.archiveReplay');
    replay.onclick=()=>{document.getElementById('dailyWeekClose')?.click();handOffDaily(true,day)};panel.append(replay);
   }
  };
  const pagedShow=scope=>{
   show(scope);
   if(!weekly){
    const detail=document.createElement('p');detail.className='v2-competition-status';
    detail.textContent=board?.my_run?.status==='completed'?t('v2.compOfficialTime',{time:formatDuration(board.my_run.score)}):!board?.my_run?t('v2.compMissedCopy'):t('daily.resumeNote');panel.prepend(detail);
   }
   if(!weekly||board?.final)mountCompetitionList(panel,{p_kind:weekly?'week':'daily',p_day:day,p_scope:scope});
   appendReplay();
  };
  document.getElementById('dailyWeekTabGeneral').onclick=()=>pagedShow('general');document.getElementById('dailyWeekTabFriends').onclick=()=>pagedShow('friends');
  pagedShow('general');
 }catch(e){if(request!==dailyDayRequest||owner!==lumenUser?.id)return;box.hidden=true;status.textContent=dailyErrorMessage(e,t)}
}
let dailyWeekToday=null;
async function openDailyWeek(today,source='result',initialMonday=weekMonday(today),onReturn=null){
 const modal=document.getElementById('dailyWeekModal');if(!modal||!today)return;
 dailyWeekToday=today;
 const current=weekMonday(today),close=document.getElementById('dailyWeekClose');
 const opener=document.activeElement;
 close.onclick=()=>{dailyWeekRequest++;closeDailyDay();modal.hidden=true;opener?.focus?.({preventScroll:true});onReturn?.()};
 document.getElementById('dailyWeekBody').onclick=event=>{const b=event.target.closest('[data-daily-day]');if(!b)return;if(b.dataset.dailyFuture==='true'){closeDailyDay();b.setAttribute('aria-pressed','true');const box=document.getElementById('dailyWeekBoard'),panel=document.getElementById('dailyWeekBoardPanel');box.hidden=false;modal.classList.add('showing-day');document.getElementById('dailyWeekBoardTitle').textContent=dailyDate(b.dataset.dailyDay);panel.replaceChildren();const title=document.createElement('h3'),copy=document.createElement('p');title.textContent=t('v2.compFuture');copy.textContent=t('v2.compFutureCopy');panel.append(title,copy);for(const id of ['dailyWeekTabGeneral','dailyWeekTabFriends'])document.getElementById(id).hidden=true;return}void openDailyDay(b.dataset.dailyDay,b)};
 const load=async monday=>{
  const request=++dailyWeekRequest,owner=lumenUser?.id,status=document.getElementById('dailyWeekStatus'),body=document.getElementById('dailyWeekBody');
  const nav=weekNavigation(monday,today),prev=document.getElementById('dailyWeekPrev'),next=document.getElementById('dailyWeekNext');
  prev.disabled=!nav.previous;next.disabled=!nav.next;prev.onclick=()=>nav.previous&&load(nav.previous);next.onclick=()=>nav.next&&load(nav.next);
  document.getElementById('dailyWeekRange').textContent=formatWeekRange(monday,addDays(monday,6),{t,locale:dailyLocale()});
  document.getElementById('dailyWeekRanking').onclick=event=>void openDailyDay(monday,event.currentTarget,true);
  closeDailyDay();status.textContent=t('daily.load');
  try{
   const week=await dailyClient.week(monday);if(request!==dailyWeekRequest||owner!==lumenUser?.id)return;
   const summary=summarizeWeek(week);
   body.innerHTML=renderDailyWeek(summary,{formatDuration,t,locale:dailyLocale(),allowFuture:true});status.textContent='';
   trackDaily('week_viewed',{week_monday:monday,week_offset:Math.round((Date.parse(monday)-Date.parse(current))/604800000),week_participations:summary.participations,week_frozen:summary.frozen,source});
  }catch(e){if(request!==dailyWeekRequest)return;body.innerHTML='';status.textContent=dailyErrorMessage(e,t)}
 };
 modal.hidden=false;close.focus({preventScroll:true});
 await load(initialMonday);
}
function readPendingDaily(){try{return JSON.parse(localStorage.getItem(DAILY_PENDING_KEY)||'null')}catch{return null}}
async function retryPendingDaily(show=false){
 const pending=readPendingDaily();if(!pending)return;
 try{const run=await dailyClient.finish(pending);localStorage.removeItem(DAILY_PENDING_KEY);if(show&&v2Shell.active()){openChallengesAt(pending.day);return}if(show){const board=await dailyClient.board(pending.day).catch(()=>null);showDailyResult({run,board,offerReminders:true})}}
 catch(e){if(/run_not_found|operation_mismatch|invalid_/.test(e?.message||''))localStorage.removeItem(DAILY_PENDING_KEY);if(show)showRewardToast(t('daily.submitError'))}
}
window.addEventListener('online',()=>{void retryPendingDaily()});
async function retryGuestFinish(day,show=false){
 if(!day||lumenUser||previewDay)return;
 try{
  const receipt=await dailyGuest.begin(day);
  if(show&&receipt?.status!=='started')showDailyResult({training:true,discovery:true,guestRun:receipt});
 }catch{if(show)showRewardToast(t('daily.submitError'))}
}
window.addEventListener('online',()=>{
 if(lumenUser)void retryGuestClaims();
 else if(socialChallenge?.guestEligible&&celebrated)void retryGuestFinish(socialChallenge.day,!document.getElementById('dailyResultModal').hidden);
});
async function finishDaily(status){
 const snap=attemptEngine.snapshot(),uses=snap?.helpUses||{},seconds=Math.max(0,Math.floor(attemptEngine.activeMs()/1000));
 const official=rankedTime(seconds,{hint:uses.hint||0,verify:uses.verify||0,guided:uses.guided||0}).score;
 if(socialChallenge.training){
  if(!socialChallenge.discovery){returnV2DailyResult({preserve:true});return}
  if(status==='completed'){
   const challenge=socialChallenge;
   showDailyResult({training:true,official,discovery:challenge.discovery,victory:true,guestPending:!!challenge.guestEligible&&!challenge.forfeited});
   if(!challenge.guestEligible||challenge.forfeited)return;
   let guestRun=null,guestPending=false;
   try{guestRun=await recordGuestDailyEvent('finish',state.map(row=>row.indexOf(2)),challenge)}catch{guestPending=true}
   if(challenge===socialChallenge&&!document.getElementById('dailyResultModal').hidden)
    showDailyResult({training:true,official,discovery:challenge.discovery,guestRun,guestPending});
  }else if(socialChallenge.discovery){
   await recordGuestDailyEvent('abandon').catch(()=>null);
   leaveDailyToSky();
  }
  else showDailyResult({training:true,official});
  return
 }
 const payload={day:socialChallenge.day,operationId:socialChallenge.operation_id,status,seconds,hint:uses.hint||0,verify:uses.verify||0,guided:uses.guided||0};
 try{await dailyClient.finish(payload);localStorage.removeItem(DAILY_PENDING_KEY);returnV2DailyResult({victory:status==='completed'})}
 catch(e){
  if(/invalid_|operation_mismatch|run_not_found/.test(e?.message||'')){showRewardToast(dailyErrorMessage(e,t));showDailyResult({run:null,board:null,official,training:false});return}
  try{localStorage.setItem(DAILY_PENDING_KEY,JSON.stringify(payload))}catch{}
  showDailyResult({pending:true,official});
 }
}
// #1030 lot 2: a PAST official Défi du jour replayed by a Premium player. The server
// returns only a past day's board identity; the run is a training run (no official
// attempt, no ranking, no standing), exempt from daily quotas like every daily run.
async function bootstrapDailyArchive(day){
 const fail=key=>{showRewardToast(t(key));return false};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!lumenSupabase)return fail('premium.archiveRequired');
 // A cold reload on the archive URL may run before account hydration (same rule as the daily).
 let attemptOwner=lumenUser?.id||'guest',signedIn=!!lumenUser;if(!signedIn){try{const user=(await lumenSupabase.auth?.getSession?.())?.data?.session?.user;signedIn=!!user;if(user)attemptOwner=user.id}catch{}}
 if(!signedIn)return fail('premium.archiveRequired');
 let archive;
 try{const {data,error}=await lumenSupabase.rpc('lumen_daily_archive',{p_day:day});if(error)throw error;archive=data}
 catch(e){return /premium_required/.test(e?.message||'')?fail('premium.archiveRequired'):(showRewardToast(dailyErrorMessage(e,t)),false)}
 let quest;try{quest=dailyQuest({questId:archive.quest_id,gridRevision:archive.grid_revision})}catch{return fail('premium.archiveUnavailable')}
 socialChallenge={daily:true,training:true,separateAttempt:true,attemptOwner,archive:true,challenge_id:'daily-'+archive.day+'-archive',day:archive.day,grid_revision:archive.grid_revision,closes_at:null,clockSkewMs:0};
 canonicalActiveQuest=quest;levelIndex=quest.legacyIndex??0;replayMode=false;
 trackDaily('opened',{daily_day:archive.day,daily_training:true});
 document.body.classList.add('daily-mode');renderDailyBanner();
 return true;
}
// #1101: Premium catch-up of a missed day of the current week. The read only
// returns the pinned grid; the first gesture (startV2Official) engages the single
// official attempt through lumen_daily_catchup_begin. The server enforces
// Premium, the never-started day, unicity and the Monday 0 h (Paris) deadline.
async function bootstrapDailyCatchup(day){
 const fail=key=>{showRewardToast(t(key));return false};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!lumenSupabase)return fail('daily.catchupUnavailable');
 let attemptOwner=lumenUser?.id,signedIn=!!lumenUser;
 if(!signedIn){try{const user=(await lumenSupabase.auth?.getSession?.())?.data?.session?.user;signedIn=!!user;if(user)attemptOwner=user.id}catch{}}
 if(!signedIn)return fail('daily.catchupUnavailable');
 let entry;
 try{entry=await dailyClient.catchup(day)}
 catch(e){return fail(/premium_required/.test(e?.message||'')?'daily.catchupPremium':'daily.catchupUnavailable')}
 let quest;try{quest=dailyQuest({questId:entry.quest_id,gridRevision:entry.grid_revision})}catch{return fail('daily.catchupUnavailable')}
 socialChallenge={daily:true,training:false,catchup:true,deferOfficial:true,separateAttempt:true,attemptOwner,challenge_id:'daily-'+entry.day,
  day:entry.day,grid_revision:entry.grid_revision,closes_at:entry.closes_at,clockSkewMs:Date.now()-Date.parse(entry.server_now)};
 if(entry.run?.status==='started')Object.assign(socialChallenge,{deferOfficial:false,operation_id:entry.run.operation_id,started_at:entry.run.started_at});
 canonicalActiveQuest=quest;levelIndex=quest.legacyIndex??0;replayMode=false;
 trackDaily('opened',{daily_day:entry.day,daily_training:false});
 document.body.classList.add('daily-mode');renderDailyBanner();
 return true;
}
function studioDailyToday(){
 const quest=canonicalQuestForLegacy(0);
 return {enabled:true,day:previewDay,quest_id:quest.id,grid_revision:quest.gridRevision??0,server_now:new Date().toISOString(),closes_at:new Date(Date.now()+8*3600e3).toISOString()};
}
// #1034: the presentation of the Daily Challenge is never shown for a fraction of a
// second: whenever it appears (reminder, link, Défis) it stays readable before the board
// or the result replaces it. A tap on it goes on at once. Nothing is started or written
// meanwhile.
const DAILY_INTRO_HOLD_MS=2500;
// Only time during which the player really sees the presentation counts: page visible
// and nothing drawn above it (opening cover, another screen).
function dailyIntroSeen(intro){
 if(intro.hidden||document.visibilityState==='hidden')return false;
 const box=(intro.firstElementChild||intro).getBoundingClientRect();
 const top=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
 return !!top&&intro.contains(top);
}
async function holdDailyIntro(){
 const intro=document.getElementById('dailyIntro'),leave=document.getElementById('dailyLeave');
 document.getElementById('dailyIntroStatus').textContent='';leave.hidden=true;
 let seen=0,skipped=false;const skip=()=>{skipped=true};intro.addEventListener('click',skip);
 const limit=Date.now()+30000;
 while(!skipped&&!intro.hidden&&seen<DAILY_INTRO_HOLD_MS&&Date.now()<limit){
  await new Promise(resolve=>setTimeout(resolve,100));
  if(dailyIntroSeen(intro))seen+=100;
 }
 intro.removeEventListener('click',skip);leave.hidden=false;
}
async function bootstrapDailyChallenge(){
 const params=new URL(location.href).searchParams;if(!params.has('daily')&&!previewDay)return false;
 if(previewDay)params.delete('archive');
 if(params.has('archive'))return bootstrapDailyArchive(params.get('archive'));
 if(params.has('catchup')&&!previewDay)return bootstrapDailyCatchup(params.get('catchup'));
 let today=previewDay?studioDailyToday():cachedDailyToday();
 if(!today){try{today=await dailyClient.today();if(today?.enabled)rememberDailyToday(today)}catch{today=null}}
 // The same answer feeds the header chip / Mon ciel entry: no second read.
 if(today)seedDailyToday(today);
 if(!today?.enabled||!today.quest_id){showRewardToast(dailyErrorMessage('daily_unavailable',t));return false}
 let quest;try{quest=dailyQuest({questId:today.quest_id,gridRevision:today.grid_revision})}catch{showRewardToast(dailyErrorMessage('daily_unavailable',t));return false}
 socialChallenge={daily:true,training:true,separateAttempt:true,attemptOwner:lumenUser?.id||'guest',challenge_id:'daily-'+today.day+'-training',day:today.day,grid_revision:today.grid_revision,closes_at:today.closes_at,clockSkewMs:Date.now()-Date.parse(today.server_now)};
 canonicalActiveQuest=quest;levelIndex=quest.legacyIndex??0;replayMode=false;
 const candidateDiscovery=(params.get('dailyLink')==='1'||!!previewDay)&&!params.has('training');
 let signedIn=!!lumenUser;if(!signedIn&&candidateDiscovery&&!previewDay){try{const user=(await lumenSupabase?.auth?.getSession?.())?.data?.session?.user;signedIn=!!user;if(user)socialChallenge.attemptOwner=user.id}catch{}}
 socialChallenge.discovery=!signedIn&&candidateDiscovery;
 socialChallenge.guestEligible=socialChallenge.discovery&&!previewDay&&today.guest_eligible===true;
 trackDaily('opened',{daily_day:today.day,daily_training:params.has('training')});
 document.body.classList.add('daily-mode');renderDailyBanner();clearInterval(dailyBannerTimer);dailyBannerTimer=setInterval(renderDailyBanner,60000);
 if(socialChallenge.discovery){
  const receipt=socialChallenge.guestEligible&&dailyGuest.read(today.day);
  if(receipt?.status==='completed')showDailyResult({training:true,discovery:true,guestRun:receipt});
  return true;
 }
 if(!signedIn&&!candidateDiscovery){try{const user=(await lumenSupabase?.auth?.getSession?.())?.data?.session?.user;signedIn=!!user;if(user)socialChallenge.attemptOwner=user.id}catch{}}
 // #1015: the intro appears immediately with a discreet loading line. #1034: never for
 // a fraction of a second. Known as already played on this device, it is not shown at
 // all; otherwise it stays long enough to be read.
 const introShown=!params.has('training')&&!(signedIn&&dailyChipState(today.day,socialChallenge.attemptOwner)==='done');
 if(!introShown)document.getElementById('dailyIntro').hidden=true;
 else{const intro=document.getElementById('dailyIntro'),status=document.getElementById('dailyIntroStatus'),start=document.getElementById('dailyStart');
  document.getElementById('dailyIntroDate').textContent=dailyDate(today.day);status.textContent=t('daily.load');start.hidden=true;
  document.getElementById('dailyTraining').hidden=true;document.getElementById('dailyShowResult').hidden=true;intro.hidden=false}
 let board=null,blocked=null;
 if(signedIn){try{board=await dailyClient.board(today.day)}catch(e){blocked=e}}else blocked='account_required';
 const run=board?.my_run||null,done=['completed','abandoned'].includes(run?.status);
 if(run?.status==='started')rememberDailyMark(DAILY_STARTED_KEY,today.day);
 // Training is offered to guests, players without nickname and after the official attempt only.
 if(params.has('training')&&(blocked||done)){document.getElementById('dailyIntro').hidden=true;renderDailyBanner();return true}
 if(params.has('training')){document.getElementById('dailyIntro').hidden=true;renderDailyBanner();return true}
 if(signedIn&&!blocked){
  if(introShown&&!previewDay)await holdDailyIntro();
  document.getElementById('dailyIntro').hidden=true;
  if(done){returnV2DailyResult();return false}
  Object.assign(socialChallenge,{training:false,deferOfficial:true,challenge_id:'daily-'+today.day});
  if(run?.status==='started'){
   const resumed=await dailyClient.begin('daily-'+today.day+'-'+crypto.randomUUID());
   if(resumed.status!=='started'){returnV2DailyResult();return false}
   Object.assign(socialChallenge,{deferOfficial:false,operation_id:resumed.operation_id,started_at:resumed.started_at});
   // #1115: a run started on another device resumes at its server elapsed time, as in V1;
   // otherwise the official time would restart from zero.
   const local=attemptEngine.peek(),hasLocal=local?.mode==='challenge'&&local.challengeId===socialChallenge.challenge_id;
   if(!hasLocal&&resumed.resumed)challengeResumeElapsedMs=Math.max(0,Date.parse(resumed.server_now)-Date.parse(resumed.started_at));
  }
  renderDailyBanner();return true;
 }
 if(done){document.getElementById('dailyIntro').hidden=true;renderDailyBanner();showDailyResult({run,board});return true}
 const intro=document.getElementById('dailyIntro'),status=document.getElementById('dailyIntroStatus'),start=document.getElementById('dailyStart'),training=document.getElementById('dailyTraining');
 // #1015: « Ma semaine » lives in the Défi du jour space, before and after playing (signed-in only, no extra read).
 {const week=document.getElementById('dailyWeekFromIntro');if(week){week.hidden=!signedIn;week.onclick=()=>void openDailyWeek(today.day,'intro')}}
 document.getElementById('dailyIntroDate').textContent=dailyDate(today.day);
 document.getElementById('dailyIntroRemaining').textContent=t('daily.endsIn',{duration:dailyDuration(Date.parse(today.closes_at)-Date.parse(today.server_now))});
 status.textContent=blocked?dailyErrorMessage(blocked,t):run?.status==='started'?t('daily.resumeNote'):'';
 start.hidden=!!blocked;start.textContent=t(run?.status==='started'?'daily.resume':'daily.start');
 training.hidden=!blocked;document.getElementById('dailyShowResult').hidden=true;
 intro.hidden=false;(blocked?training:start).focus({preventScroll:true});
 return await new Promise(resolve=>{
  document.getElementById('dailyLeave').onclick=()=>{exitDailyMode();resolve(false)};
  training.onclick=()=>{intro.hidden=true;renderDailyBanner();resolve(true)};
  start.onclick=async()=>{
   start.disabled=true;
   try{
    const res=await dailyClient.begin('daily-'+today.day+'-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)).replace(/[^A-Za-z0-9._-]/g,''));
    // The server day decides. An intro left open across midnight Paris must
    // not play yesterday's grid against today's official attempt: reload on
    // the server day (the attempt then resumes at its server elapsed time).
    if(res.day&&res.day!==today.day){try{sessionStorage.removeItem(DAILY_TODAY_KEY)}catch{}status.textContent=t("board.dailyRollover");location.replace(dailyUrl());return}
    if(res.status!=='started'){intro.hidden=true;showDailyResult({run:res,board:await dailyClient.board(today.day).catch(()=>null)});resolve(true);return}
    Object.assign(socialChallenge,{training:false,challenge_id:'daily-'+today.day,operation_id:res.operation_id,started_at:res.started_at});
    rememberDailyMark(DAILY_STARTED_KEY,today.day);
    const local=attemptEngine.peek(),hasLocal=local?.mode==='challenge'&&local.challengeId===socialChallenge.challenge_id;
    if(!hasLocal&&res.resumed)challengeResumeElapsedMs=Math.max(0,Date.parse(res.server_now)-Date.parse(res.started_at));
    intro.hidden=true;renderDailyBanner();resolve(true);
   }catch(e){status.textContent=dailyErrorMessage(e,t);start.disabled=false}
  };
 });
}

// #35 (EPIC #881 Lot 2): optional friends and direct challenges, accounts only.
// Direct challenges reuse existing challenges (same engine, same #889 rule).
const friendsClient=createFriendsClient(lumenSupabase);
let friendsBadgeLoading=false;
async function refreshFriendsBadge(){
 const badge=document.getElementById("friendsBadge");if(!badge)return;
 if(!lumenUser||friendsBadgeLoading){if(!lumenUser)badge.hidden=true;return}
 friendsBadgeLoading=true;
 try{const [list,inbox]=await Promise.all([friendsClient.list(),friendsClient.inbox()]);const count=list.filter(r=>r.state==='incoming').length+inbox.received.filter(r=>r.status==='pending').length;badge.hidden=!count;badge.textContent=count||""}
 catch{badge.hidden=true}finally{friendsBadgeLoading=false}
}
async function refreshFriends(){
 const guest=!lumenUser;
 document.getElementById("friendsAccountRequired").hidden=!guest;document.getElementById("friendsBody").hidden=guest;
 if(guest)return;
 try{
  const [list,inbox,mine]=await Promise.all([friendsClient.list(),friendsClient.inbox(),challengeClient.sent().catch(()=>myChallengeRows)]);
  myChallengeRows=mine||[];lastFriendInbox=inbox;
  // #1035: received challenges shown here are read for the push too (no later notification).
  if(!document.getElementById("friendsModal").hidden&&inbox.received.some(r=>(r.status||'pending')==='pending'))void markChallengeInboxSeen();
  document.getElementById("friendsList").innerHTML=renderFriendRows(list,t);
  renderFriendDuels();
  // #896: finished received duels need both performances (read-only get, cached).
  for(const row of inbox.received.filter(r=>["completed","abandoned"].includes(r.status)&&!receivedDuels.has(r.challenge_id)).slice(0,12)){
   receivedDuels.set(row.challenge_id,'loading');
   challengeClient.get(row.challenge_id).then(data=>{receivedDuels.set(row.challenge_id,data||'error')}).catch(()=>{receivedDuels.set(row.challenge_id,'error')}).finally(renderFriendDuels);
  }
 }catch(e){document.getElementById("friendStatus").textContent=friendErrorMessage(e,t)}
 void refreshFriendsBadge();
}
function renderFriendDuels(){
 if(!lastFriendInbox)return;
 document.getElementById("friendChallengesReceived").innerHTML=renderFriendReceived(lastFriendInbox.received,duelContext({details:receivedDuels}));
 document.getElementById("friendChallengesSent").innerHTML=renderFriendSent(lastFriendInbox.sent,duelContext({listRows:myChallengeRows}));
}
// #972: explicit, bounded partial search. One RPC per submitted query and page;
// an identical query is served from this modal's memory, and nothing is sent
// below 3 letters/digits or while the same search is in flight.
let friendSearch=null,friendSearchCache=new Map(),friendSearchFlight=null;
function renderFriendSearch(){
 const box=document.getElementById("friendSearchResults"),more=document.getElementById("friendSearchMore");
 box.hidden=!friendSearch;more.hidden=!friendSearch?.more;
 if(friendSearch)box.innerHTML=renderFriendSearchRows(friendSearch.rows,t);
}
function patchFriendSearch(nickname,state){
 if(!friendSearch)return;const key=String(nickname).toLowerCase();
 for(const row of friendSearch.rows)if(String(row.nickname).toLowerCase()===key)row.state=state;
 friendSearchCache.clear();renderFriendSearch();
}
async function runFriendSearch(raw,page){
 const status=document.getElementById("friendStatus"),query=friendSearchQuery(raw);
 if(!friendSearchReady(query)){status.textContent=t('friends.error.query_too_short');return}
 const key=query.toLowerCase()+'#'+page;if(friendSearchFlight===key)return;
 const cached=friendSearchCache.get(key);
 const apply=data=>{const rows=page>0&&friendSearch?.query===query?[...friendSearch.rows,...data.results]:data.results;friendSearch={query,page,rows,more:data.more&&page<FRIEND_SEARCH_PAGES-1};status.textContent="";renderFriendSearch()};
 if(cached){apply(cached);return}
 friendSearchFlight=key;status.textContent=t('friends.searching');
 try{const data=await friendsClient.find(query,page);friendSearchCache.set(key,data);if(friendSearchFlight===key)apply(data)}
 catch(e){status.textContent=friendErrorMessage(e,t)}
 finally{if(friendSearchFlight===key)friendSearchFlight=null}
}
function openFriends(){friendSearch=null;friendSearchCache=new Map();renderFriendSearch();document.getElementById("friendStatus").textContent="";document.getElementById("friendsModal").hidden=false;void refreshFriends();playerCard().mountPreference(document.querySelector("#friendsModal .social-card"))}
async function openFriendPicker(challengeId){
 const modal=document.getElementById("friendPickerModal"),list=document.getElementById("friendPickerList"),status=document.getElementById("friendPickerStatus");
 status.textContent="";list.innerHTML="";modal.hidden=false;modal.dataset.challengeId=challengeId;
 try{
  const friends=friendsOnly(await friendsClient.list());
  list.innerHTML=friends.length?friends.map(f=>'<button type="button" data-pick-friend="'+escapeHtml(f.nickname)+'">'+escapeHtml(f.nickname)+'</button>').join(''):'<p class="social-note">Ajoute d’abord des amis dans « Amis et défis ».</p>';
 }catch(e){status.textContent=friendErrorMessage(e,t)}
}
function setupFriends(){
 const open=document.getElementById("openFriends");if(!open)return;
 open.onclick=openFriends;
 document.getElementById("friendsClose").onclick=()=>document.getElementById("friendsModal").hidden=true;
 document.getElementById("friendsOpenMyChallenges").onclick=()=>{document.getElementById("friendsModal").hidden=true;openMyChallenges()};
 document.getElementById("friendAddForm").onsubmit=async event=>{
  event.preventDefault();void runFriendSearch(document.getElementById("friendNicknameInput").value,0);
 };
 document.getElementById("friendSearchMore").onclick=()=>{if(friendSearch?.more)void runFriendSearch(friendSearch.query,friendSearch.page+1)};
 document.getElementById("friendsModal").addEventListener("click",async event=>{
  const friendAction=event.target.closest("[data-friend-action]"),challengeAction=event.target.closest("[data-challenge-action]");
  if(friendAction){
   const nickname=friendAction.closest("[data-nickname]")?.dataset.nickname,action=friendAction.dataset.friendAction,status=document.getElementById("friendStatus");
   // #921: in-game confirmation; nothing is removed unless the player confirms.
   if(action==='remove'){lumenConfirm().open({title:t('social.removeFriendTitle',{name:nickname}),copy:t('social.removeFriendCopy',{name:nickname}),cancel:t('social.removeFriendKeep'),confirm:t('social.removeFriendYes'),tone:'danger',returnFocus:friendAction,
    onConfirm:async()=>{try{await friendsClient.remove(nickname);status.textContent="";void refreshFriends()}catch(e){status.textContent=friendErrorMessage(e,t)}}});return}
   try{
    if(action==='add'){const state=await friendsClient.request(nickname);patchFriendSearch(nickname,state);status.textContent=t(state==='friends'?'friends.nowFriends':'friends.requestSent');void refreshFriends();return}
    if(action==='accept'){await friendsClient.respond(nickname,true);patchFriendSearch(nickname,'friends')}else if(action==='decline')await friendsClient.respond(nickname,false);else{await friendsClient.remove(nickname);patchFriendSearch(nickname,'none')}
    status.textContent="";void refreshFriends()}
   catch(e){status.textContent=friendErrorMessage(e,t)}
  }
  if(challengeAction){const id=challengeAction.closest("[data-challenge-id]")?.dataset.challengeId,data=receivedDuels.get(id);
   if(id&&challengeAction.dataset.challengeAction==='result'&&data&&typeof data==='object'){showDuelCard(duelFromChallenge(data));return}
   if(id)location.href=socialChallengeUrl(id)}
  handleDuelAction(event);
 });
 document.getElementById("myChallengesList")?.addEventListener("click",event=>{const send=event.target.closest("[data-send-friend]");if(send){openFriendPicker(send.dataset.sendFriend);return}if(handleChallengeHistoryAction(event))return;handleDuelAction(event)});
 const sendFriend=document.getElementById("challengeSendFriend");if(sendFriend)sendFriend.onclick=()=>{if(pendingChallengeId)openFriendPicker(pendingChallengeId)};
 document.getElementById("friendPickerClose").onclick=()=>document.getElementById("friendPickerModal").hidden=true;
 document.getElementById("friendPickerList").addEventListener("click",async event=>{
  const pick=event.target.closest("[data-pick-friend]");if(!pick)return;
  const modal=document.getElementById("friendPickerModal"),status=document.getElementById("friendPickerStatus");
  try{const result=await friendsClient.sendChallenge(modal.dataset.challengeId,pick.dataset.pickFriend);status.textContent=result==='already_sent'?"Déjà envoyé à "+pick.dataset.pickFriend+".":"Défi envoyé à "+pick.dataset.pickFriend+" !";trackLumenEvent("challenge_sent_to_friend",null,{})}
  catch(e){status.textContent=friendErrorMessage(e,t)}
 });
}
let penaltySurface=null;
function clearPenaltyIndicator(){const label=document.getElementById('timePenalty');if(label){clearTimeout(label.dismiss);label.getAnimations?.().forEach(a=>a.cancel());label.hidden=true}}
function showPenaltyIndicator({kind,delta}){
 clock();const time=document.getElementById('time');let label=document.getElementById('timePenalty');
 if(!label){label=document.createElement('span');label.id='timePenalty';label.className='time-penalty';label.setAttribute('role','status');time.after(label)}
 clearPenaltyIndicator();label.textContent='+'+(RANKING_PENALTIES[kind]*delta)+' s';label.hidden=false;
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)label.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-8px)'}],{duration:1400});
 label.dismiss=setTimeout(()=>label.hidden=true,1400);
}
const dailyAttemptStorage=createDailyAttemptStorage(localStorage,()=>socialChallenge?.virtual?{owner:socialChallenge.attemptOwner,duel:socialChallenge.challenge_id,challengeId:socialChallenge.challenge_id}:socialChallenge?.daily&&socialChallenge.separateAttempt?{owner:socialChallenge.attemptOwner,day:socialChallenge.day,archive:!!socialChallenge.archive,training:socialChallenge.training,challengeId:socialChallenge.challenge_id}:null);
// #1251 P2: a non-won attempt is closed once, through the screen journal.
function closeAudienceAttempt(attempt,outcome){
 guestJourney.closed(attempt,outcome);
 if(!screenJournal||!audienceOn())return;
 screenJournal.use(lumenUser.id);
 const item=attemptClosure(attempt,outcome,{platform:audiencePlatformNow(),version:appVersion()});
 if(item)screenJournal.close(item);
}
const attemptEngine=createAttemptEngine({storage:dailyAttemptStorage,onClose:closeAudienceAttempt,onChange:attempt=>{guestJourney.observe(attempt);updateAttemptUI();const surface=attempt?attempt.attemptId+':'+(attempt.resetCount||0):null;if(surface!==penaltySurface){clearPenaltyIndicator();penaltySurface=surface}},onAssistanceUse:showPenaltyIndicator});
Object.defineProperty(attemptEngine,'storageKey',{get:()=>dailyAttemptStorage.key()});
// #1294: an account proves the official-time capability when it signs in; a guest never
// did, so its ranked wins had no official time. The guest rankings only open on a server
// that already keeps official times (later migration): an open guest session is that proof.
function capturedTiming(){return qaActive||officialTimingSupported(lumenSupabase)||!lumenUser&&!!guestRankingSession()?{timing:attemptTiming(attemptEngine.snapshot()??{})}:{}}
function guestRankingSession(){return !lumenUser&&!qaActive&&!authSessionPending?guestRanking?.current()??null:null}
const rankingContext=()=>{const g=guestRankingSession();return g?{owner:g.owner,client:g.client,nickname:'',qa:false,guest:true}:{owner:lumenUser?.id,client:lumenSupabase,nickname:lumenNickname,qa:qaActive}};
const rankingClient=createRankingClient({storage:localStorage,getContext:rankingContext,guestPending:(id,op)=>guestRanking?.pending(id,op),currentGridRevision:id=>{const q=canonicalQuestById(id);return q?q.gridRevision??0:null}});
let invalidateRevisedQuestStats=()=>{};
const rankingView=createRankingView({client:rankingClient,getContext:rankingContext,format:seconds=>formatDuration(seconds),onUpdate:update=>{renderVictoryRank(update);if(update.state==='ready'&&!questReview&&inheritsQuestRecord(update.quest))invalidateRevisedQuestStats(update.quest.constellationId);if(questReview&&update.state==='ready')mountCompetitionList(rankingView.root,{p_kind:'quest',p_id:update.quest.id,p_grid_revision:update.quest.gridRevision??0,p_scope:'general'},update.data)},onGroups:(quest,origin)=>openGroupRanking(quest,origin),t});
// #974: the only general ranking exposed is the adventure ranking.
let groupRanking=null,premiumStats=null,sevenDays=null;
function openGroupRanking(quest,origin){
 if(!quest?.packId)return;
 const pack=CONTENT_PACKS.find(p=>p.id===quest.packId);
 groupRanking?.open({adventureId:quest.packId,adventureName:pack?adventureDisplayName(pack,t):null,origin});
}
let nicknameOnboardingOwner=null;
let nicknameOnboardingBusy=false;
function showMandatoryNickname(required,owner=lumenUser?.id){
 const dialog=document.getElementById('mandatoryNickname');
 if(!dialog)return;
 if(!required||!owner||owner!==lumenUser?.id||qaActive){
  dialog.hidden=true;nicknameOnboardingOwner=null;return;
 }
 if(nicknameOnboardingOwner!==owner){
  nicknameOnboardingOwner=owner;
  const input=document.getElementById('mandatoryNicknameInput');
  if(input)input.value=lumenNickname||'';
 }
 dialog.hidden=false;
 const account=document.getElementById('accountOptin');if(account)account.hidden=true;
 const status=document.getElementById('mandatoryNicknameStatus');if(status&&!nicknameOnboardingBusy)status.textContent='';
 document.getElementById('mandatoryNicknameInput')?.focus();
}
async function submitMandatoryNickname(){
 if(nicknameOnboardingBusy||!lumenUser||qaActive)return;
 const owner=lumenUser.id,input=document.getElementById('mandatoryNicknameInput');
 const status=document.getElementById('mandatoryNicknameStatus'),button=document.getElementById('mandatoryNicknameSave');
 nicknameOnboardingBusy=true;if(button)button.disabled=true;
 if(status)status.textContent='Enregistrement du pseudo…';
 try{
  const result=await saveLumenNickname(input?.value);
  if(lumenUser?.id!==owner)return;
  if(!result.ok){
   if(status)status.textContent=result.reason==='length'?'Choisis un pseudo de 3 à 20 caractères.':result.reason==='unavailable'?'Ce pseudo est déjà pris. Essaie-en un autre.':'Enregistrement impossible. Vérifie ta connexion et réessaie.';
   return;
  }
  // Only a successful server write unlocks the onboarding.
  showMandatoryNickname(false);
  void refreshRankingAccount();
 }catch{
  if(status)status.textContent='Connexion indisponible. Réessaie.';
 }finally{nicknameOnboardingBusy=false;if(button)button.disabled=false}
}
document.getElementById('mandatoryNicknameSave')?.addEventListener('click',()=>void submitMandatoryNickname());
document.getElementById('mandatoryNicknameInput')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void submitMandatoryNickname()}});
document.getElementById('mandatoryNicknameSignout')?.addEventListener('click',async()=>{await signOutExplicitly();showMandatoryNickname(false)});
function showErasedAccountNotice(show){const notice=document.getElementById('erasedAccountNotice');if(notice)notice.hidden=!show}
document.getElementById('erasedAccountSignout')?.addEventListener('click',async()=>{await signOut();showErasedAccountNotice(false)});
document.getElementById('accountSwitchHoldSignout')?.addEventListener('click',async()=>{await signOutExplicitly()});
document.getElementById('signedOutLogin')?.addEventListener('click',()=>openEmailAccountOffer('login'));
document.getElementById('signedOutSignup')?.addEventListener('click',()=>openEmailAccountOffer('signup'));
document.getElementById('accountSwitchHoldRetry')?.addEventListener('click',()=>{void retryAccountCloudSync()});
// #711: the report is shown inside the hold card: the account menu sits under the hold.
document.getElementById('accountSwitchHoldDiagnostic')?.addEventListener('click',()=>{
 const box=document.getElementById('accountSwitchHoldReport'),text=document.getElementById('accountSwitchHoldReportText');if(!box||!text)return;
 text.value=cloudDiagnosticReport();box.hidden=false;
 const copy=document.getElementById('accountSwitchHoldCopy');if(copy)copy.textContent='Copier le diagnostic';
});
document.getElementById('accountSwitchHoldCopy')?.addEventListener('click',async()=>{
 const text=document.getElementById('accountSwitchHoldReportText'),copy=document.getElementById('accountSwitchHoldCopy');if(!text)return;
 try{await navigator.clipboard.writeText(text.value);if(copy)copy.textContent='Diagnostic copié ✓'}
 catch(_){text.focus();text.select();if(copy)copy.textContent='Sélectionner puis copier'}
});
addEventListener('online',()=>updateAccountSwitchHold());addEventListener('offline',()=>updateAccountSwitchHold());
try{updateAccountSwitchHold()}catch{} // Before the session is restored (no flash of the previous account).
async function refreshRankingAccount(){
 const c=rankingContext();if(!c.owner||!c.client||c.qa){showErasedAccountNotice(false);return}
 // #316: an erased account kept for another app can never write Lumen data again.
 try{const {data:erased,error}=await c.client.rpc('lumen_account_erased');
  if(!error&&erased===true&&rankingContext().owner===c.owner){showMandatoryNickname(false);showErasedAccountNotice(true);return}
 }catch{}
 showErasedAccountNotice(false);
 void refreshOfficialTimingSupport(c.client).then(()=>refreshOfficialRecordLabel());
 try{const {data,error}=await c.client.rpc('lumen_ranking_account');if(error||rankingContext().owner!==c.owner||rankingContext().client!==c.client)return;
  document.getElementById('rankingRejoin').hidden=!data?.withdrawn;
  const status=document.getElementById('rankingAccountStatus');status.textContent=data?.nicknameRequired?'Choisis un pseudo unique de 3 à 20 caractères pour les classements.':data?.withdrawn?'Participation désactivée. Tu peux rejoindre le classement depuis Compte.':'Les nouvelles performances admissibles participent automatiquement après activation. Ton pseudo, ton rang et ton temps sont visibles aux joueurs connectés.';
  showMandatoryNickname(Boolean(data?.nicknameRequired),c.owner);
 }catch{}
}
document.getElementById('rankingRejoin').onclick=async()=>{try{await rankingClient.membership(true,lumenNickname);await refreshRankingAccount()}catch{document.getElementById('rankingAccountStatus').textContent='Choisis un pseudo disponible avant de rejoindre le classement.'}};
function stageRanking(){if(socialChallenge||learningReplayActive()||qaActive)return;try{rankingClient.stage(activeQuest(),attemptEngine.snapshot())}catch{}}
async function refreshOfficialRecordLabel(){
 const quest=activeQuest(),owner=lumenUser?.id,client=lumenSupabase;
 if(qaActive||socialChallenge||!owner||!officialTimingSupported(client)||!questIsCompleted(lumenProgress,quest.id))return;
 try{const {data,error}=await client.rpc('lumen_get_official_records',{p_quest_id:quest.id,p_grid_revision:quest.gridRevision??0});
  if(error||lumenUser?.id!==owner||lumenSupabase!==client||activeQuest().id!==quest.id||socialChallenge)return;
  const label=document.getElementById('personalRecord');label.textContent=questRecordLabel(data,formatDuration,quest,t);label.hidden=!label.textContent;
 }catch{}
}
// #851: the private record shown beside the best officially ranked time.
function personalBestSeconds(quest){try{const best=questRecordTime(questPerformanceRecord(quest,lumenProgress),quest);return Number.isSafeInteger(best)?best:null}catch{return null}}
function showRanking(){if(socialChallenge||learningReplayActive()||qaActive||!rankingContext().owner)return;const a=attemptEngine.snapshot();rankingView.show(activeQuest(),attemptOperationId(a),{personalBest:personalBestSeconds(activeQuest())});rankingView.mount()}
// #984: a failed send still counts for the shown victory (retrying, then failed).
function refreshRankingQueue(options){return rankingClient.flush(options).then(r=>rankingView.refresh(r,options)).catch(error=>{if(error?.results?.length)return rankingView.refresh(error.results,options).then(()=>rankingView.noteFailure());rankingView.noteFailure()})}
async function recoverGuestWins(onReady){
 if(!guestRanking||qaActive||lumenUser||authSessionPending)return;
 try{
  if(guestRanking.due()){
   if(!await guestRanking.ensure()||!guestRankingSession())return;
   onReady?.();
   await guestRanking.resume(commitGuestVictory,entry=>{
    const {quest,attempt}=entry.capture;
    if(attemptOperationId(attempt)!==entry.operationId||!rankingClient.stage(quest,attempt))throw Error('guest_capture_unavailable');
   },()=>!!guestRankingSession());
  }else await guestRanking.restore();
  if(guestRankingSession())await refreshRankingQueue({background:true});
 }catch{recordCloudDiagnostic('guest_victory_pending',{reason:'storage'})}
}
addEventListener('online',()=>{if(lumenUser)void refreshRankingQueue();else{guestRanking?.reconnect();void recoverGuestWins()}});
document.getElementById('rankingWithdraw').onclick=async()=>{
 const c=rankingContext(),button=document.getElementById('rankingWithdraw');button.disabled=true;
 try{await rankingClient.membership(false);if(rankingContext().owner===c.owner){rankingView.clear();await refreshRankingAccount();document.getElementById('rankingAccountStatus').textContent='Temps retirés des classements.'}}
 catch{if(rankingContext().owner===c.owner)document.getElementById('rankingAccountStatus').textContent='Retrait non confirmé. Réessaie.'}
 finally{button.disabled=false}
};
setInterval(()=>{if(lumenUser&&!qaActive)void refreshRankingQueue({background:true});else void recoverGuestWins()},30000);
new MutationObserver(()=>rankingView.mount()).observe(document.getElementById('skyReveal'),{attributes:true,attributeFilter:['hidden']});
function attemptMode(){return socialChallenge?"challenge":replayMode?"replay":"campaign"}
function activeQuest(){return canonicalActiveQuest??canonicalQuestForLegacy(levelIndex)}
function activeQuestOrdinal(){return activeQuest().ordinal}
function activeBonusChallenge(){return socialChallenge?null:questRewardDefinition(activeQuest()).bonus}
function hintUsedInAttempt(){const a=attemptEngine.snapshot();return a?.rankingVersion===1?(a.helpUses?.hint||0)>0:!!usedHintThisGame||(a?.helpUses?.hint||0)>0}
function campaignAccessAttempt(){
 const live=attemptEngine.snapshot();if(live)return live;
 try{
  if(lumenUser&&localStorage.getItem('lumenCloudOwnerId')!==lumenUser.id)return null;
  const saved=JSON.parse(localStorage.getItem(attemptEngine.storageKey)||'null');
  return saved?.attemptId&&saved.startedAt&&['campaign','replay'].includes(saved.mode)&&['RUNNING','PAUSED'].includes(saved.state)?saved:null;
 }catch{return null}
}
function updateAttemptUI(){
 queueUxVariant();
 const a=attemptEngine.snapshot(),mask=document.getElementById("attemptMask"),pause=document.getElementById("attemptPause"),abandon=document.getElementById("attemptAbandon");
 if(!mask)return;
 const ready=a?.state===ATTEMPT_STATES.READY,paused=a?.state===ATTEMPT_STATES.PAUSED;
 const opening=ready&&!!socialChallenge?.startPending;
 mask.hidden=!(ready||paused)||(ready&&(learningQuestActive()||socialChallenge?.discovery));
 // #925: a paused grid is out of reach for touch, keyboard and screen readers.
 const grid=document.getElementById("board");if(grid)grid.inert=paused;
 document.getElementById("attemptMaskTitle").textContent=t(opening?"board.opening":paused?"board.paused":"board.ready");
 document.getElementById("attemptMaskCopy").textContent=t(opening?"board.openingCopy":paused?"board.pausedCopy":"board.readyCopy");
 mask.ariaBusy=String(opening);
 const record=document.getElementById('personalRecord'),quest=activeQuest();
 if(record){record.textContent=!socialChallenge&&questIsCompleted(lumenProgress,quest.id)?questRecordLabel(questPerformanceRecord(quest,lumenProgress),formatDuration,quest,t):'';record.hidden=!record.textContent}
 if(pause){pause.hidden=!a||![ATTEMPT_STATES.RUNNING,ATTEMPT_STATES.PAUSED].includes(a.state);pause.textContent=t(paused?"board.resume":"board.pause")}
 // #908: after the first move every mode can abandon (except the scripted lesson).
 if(abandon)abandon.hidden=!a||learningQuestActive()||![ATTEMPT_STATES.RUNNING,ATTEMPT_STATES.PAUSED].includes(a.state);
 const next=document.getElementById('completedQuestNext');
 if(next)next.hidden=!!socialChallenge||learningReplayActive()||celebrated||!!a&&a.state!==ATTEMPT_STATES.READY||!completedQuestSuccessor();
}
function completedQuestSuccessor(){
 const played=activeQuest(),quests=canonicalQuestList(),index=quests.findIndex(q=>q.id===played.id);
 if(index<0||!questIsCompleted(lumenProgress,played.id))return null;
 if(inBadgeJourney())return nextBadgeJourneyQuest();
 const next=quests[index+1];
 return next&&(next.legacyIndex===null?canonicalQuestAvailable(next):questIsAccessible(next.legacyIndex))?next:null;
}
function advanceCompletedQuest(){
 const next=completedQuestSuccessor();
 if(!next||socialChallenge||learningReplayActive())return;
 if(inBadgeJourney()){launchBadgeJourneyQuest(next);return}
 if(next.legacyIndex===null){startCanonicalQuest(next);return}
 if(questIsCompleted(lumenProgress,next.id)){startReplay(next.legacyIndex);return}
 launchUnsolvedQuest(next,()=>{
  canonicalActiveQuest=null;levelIndex=next.legacyIndex;replayMode=false;
  loadPuzzle();refreshJourney();
 });
}
document.getElementById('completedQuestNext').onclick=advanceCompletedQuest;
// #761: badge qualification (and therefore ranking facts.qualifying) is decided
// when the run starts, like the server ranking cooldown, not when the grid opened.
function currentBadgeQualification(){return !socialChallenge&&questBadgeQualification(activeQuest(),lumenProgress,Math.max(canonicalScopeProgress(lumenProgress).completed,activeQuestOrdinal()))&&questCooldownRemaining(activeQuest())===0}
// #908: the 15-minute window runs from the start of the last qualifying run
// (victory, abandon or not), per player; never from an abandon or a reload.
function qualificationOwner(){return qaActive?'qa':lumenUser?.id||'guest'}
function questCooldownRecord(quest){let started=null;try{started=qualifyingStartedAt(localStorage,qualificationOwner(),quest?.id)}catch{}return withQualifyingStart(questPerformanceRecord(quest,lumenProgress),started)}
function questCooldownRemaining(quest){return badgeCooldownRemaining(questCooldownRecord(quest))}
// #1337: the same window, as Mon ciel and the launches of a quest show it. A quest not
// solved yet is paused too once abandoned; its own run still in progress is resumed, so
// it has neither hourglass nor warning.
function questResumable(quest){
 if(socialChallenge)return false;
 if(liveAbandonableAttempt()&&activeQuest()?.id===quest.id)return true;
 return !!lumenUser&&playReviewNavigation.available()&&hasPlayReviewAttempt(localStorage,attemptEngine.storageKey,lumenUser.id,playReviewAttemptId(quest));
}
function questPauseRemaining(quest){
 return !questIsCompleted(lumenProgress,quest.id)&&questResumable(quest)?0:questCooldownRemaining(quest);
}
// One window of one quest: an accepted warning is not repeated on the « Commencer » mask.
function questWindowKey(quest){return quest.id+'|'+(questCooldownRecord(quest)?.lastQualifiedAt??'')}
let acceptedPause=null,abandonedWindow=null;
function launchUnsolvedQuest(quest,launch){
 if(questIsCompleted(lumenProgress,quest.id)||!questPauseRemaining(quest)){launch();return}
 showReplayCooldown(quest,launch);
}
// The board waiting behind Mon ciel (Jouer tab) is also a way back into the quest.
function readyBoardNeedsWarning(){
 const quest=activeQuest(),a=attemptEngine.snapshot();
 if(!quest||socialChallenge||learningReplayActive()||a?.state!==ATTEMPT_STATES.READY||!questCooldownRemaining(quest))return false;
 const key=questWindowKey(quest);
 return acceptedPause!==key&&(abandonedWindow===key||!questIsCompleted(lumenProgress,quest.id));
}
// Another device or a reconnection: the server ranking window only demotes.
function demoteForServerWindow(attemptId){const before=attemptEngine.snapshot();if(!before?.qualifying)return;const after=attemptEngine.disqualify(attemptId);if(after&&!after.qualifying)updateBadgeQualificationStatus()}
// #1030 LUMEN Premium daily quotas (docs/PREMIUM_1030.md). Inert unless the
// commercial model is public or the account holds premium_preview. Checked only
// at the first gesture of a new attempt identity: a reset, a resumed run or a run
// in progress is never interrupted or counted again.
const quotaLedgers=new Map();
function quotaLedgerFor(owner){let ledger=quotaLedgers.get(owner);if(!ledger){ledger=createQuotaLedger({owner});quotaLedgers.set(owner,ledger)}return ledger}
const commerce=createCommerceClient({rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({data:null,error:new Error('cloud_unavailable')}),
 ledgerFor:quotaLedgerFor,onChange:()=>refreshPremiumBadge()});
let questConstellationOrdinals=null;
function commerceSignedIn(){return !!lumenUser&&!qaActive}
async function refreshCommerce(force=false){
 const owner=qualificationOwner(),signedIn=commerceSignedIn();
 await commerce.refresh({owner,signedIn,previewCapability:signedIn&&hasInternalCapability('premium_preview'),force});
 void commerce.sync({owner,signedIn});
}
function premiumQuotaGate(){
 const st=commerce.state;if(!quotasApply(st))return null;
 const quest=activeQuest();if(!quest)return null;
 const ledger=quotaLedgerFor(qualificationOwner()),threshold=st.config.thresholdConstellation,quests=canonicalQuestList();
 const ord=(questConstellationOrdinals??=constellationOrdinals(quests)).get(quest.id)??0;
 const durable=!!ledger.snapshot().activatedAt;
 const activated=durable||activationReached({quests,threshold,isCompleted:q=>questIsCompleted(lumenProgress,q.id)});
 const decision=quotaDecision({config:st.config,premium:st.premium,preview:st.preview,activated,thresholdQuest:ord>=threshold,
  exempt:!!socialChallenge||learningReplayActive()||scriptedLearningActive(),
  kind:attemptQuotaKind({wonBefore:questIsCompleted(lumenProgress,quest.id)}),used:ledger.used()});
 return {...decision,ledger,persistActivation:decision.counted&&!durable,questId:quest.id};
}
function recordQuotaAttempt(gate,started){
 if(!gate?.counted||!started?.attemptId)return;
 if(gate.persistActivation)gate.ledger.activate({at:started.startedAt,questId:gate.questId});
 gate.ledger.record({attemptId:started.attemptId,questId:gate.questId,kind:gate.kind,startedAt:started.startedAt});
 // Batched: one call when close to a limit or every few attempts, never per gesture.
 if(gate.remaining===undefined||gate.remaining<=2||gate.ledger.pending().length>=3)void commerce.sync({owner:qualificationOwner(),signedIn:commerceSignedIn()});
}
// #1044 shop and limit journal (signed-in accounts only, aggregated in Analytics).
const commerceJournal=createCommerceJournal({rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({data:null,error:new Error('cloud_unavailable')})});
function journal(){commerceJournal.use(commerceSignedIn()?lumenUser.id:null);return commerceJournal}
screenJournal=createScreenJournal({rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({data:null,error:new Error('cloud_unavailable')}),
 platform:audiencePlatformNow,enabled:()=>!audienceOptedOut()});
// #1251: per-device opposition to the audience measurement (Mon espace → Données).
function renderAudienceChoice(){
 const input=document.getElementById('audienceMeasure');if(!input)return;
 const gpc=navigator.globalPrivacyControl===true;
 input.checked=!audienceOptedOut();input.disabled=gpc;
 const status=document.getElementById('audienceMeasureStatus');if(status)status.textContent=gpc?t('account.audienceGpc'):'';
}
{const input=document.getElementById('audienceMeasure');if(input)input.onchange=()=>{
 setAudienceOptOut(!input.checked);
 if(!input.checked){screenJournal.forget();guestJourney.forget();acquisition.forget()}
 renderAudienceChoice();
};renderAudienceChoice()}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){void journal().flush();void screenJournal.flush()}});
let pendingShopOrigin=null;
function journalChannel(){return isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp?'play':'web'}
function onShopOpen({pack,source,premium}){
 const origin=pendingShopOrigin||source||'locked_adventure';pendingShopOrigin=null;
 const channel=journalChannel(),product=premium?PREMIUM_PRODUCT_ID:pack?.id;
 const price=channel==='play'?priceFromLabel(playPriceLabels[product]):premium&&Number.isInteger(commerce.state.config.premiumPriceCents)?{priceCents:commerce.state.config.premiumPriceCents,currency:'EUR'}:{};
 journal().openVisit({origin,channel,product,...price});
}
function premiumOfferAvailable(){const st=commerce.state;return st.preview||!!(st.config.premiumEnabled&&st.config.shopPremium&&st.config.premiumProductActive)}
function showQuotaLimit(gate){
 const replay=gate.reason==='replay_limit',offer=premiumOfferAvailable();
 lumenConfirm().open({title:t(replay?'premium.replayLimitTitle':'premium.newLimitTitle'),copy:t(replay?'premium.replayLimitCopy':'premium.newLimitCopy',{limit:gate.limit}),
  cancel:t(offer?'premium.later':'premium.ok'),confirm:offer?t('premium.discover'):t('premium.ok'),onConfirm:()=>{if(offer)openPremiumOffer(replay?'quota_replay':'quota_new')}});
 journal().limitShown(replay?'replay':'new');
}
// #1030 owner report 27/11: the limit dialog must land on the shop, not on Mon ciel.
function openPremiumOffer(origin='other'){pendingShopOrigin=origin;openJourneyMap(true);if(!skyNavigation.showPremiumOffer?.(undefined,origin))pendingShopOrigin=null}
// Premium-only entries: shown to Premium accounts, in QA preview, or once the free
// player has reached the threshold (never during the discovery phase).
function premiumActivated(){
 const st=commerce.state,ledger=quotaLedgerFor(qualificationOwner());
 return !!ledger.snapshot().activatedAt||activationReached({quests:canonicalQuestList(),threshold:st.config.thresholdConstellation,isCompleted:q=>questIsCompleted(lumenProgress,q.id)});
}
function premiumStatsOpen(origin){
 const st=commerce.state;
 if(st.premium||st.preview){void premiumStats?.open({origin});return}
 const offer=premiumOfferAvailable();
 lumenConfirm().open({title:t('premiumStats.title'),copy:t('premiumStats.required'),cancel:t(offer?'premium.later':'premium.ok'),confirm:offer?t('premium.discover'):t('premium.ok'),returnFocus:origin,onConfirm:()=>{if(offer)openPremiumOffer('premium_feature')}});
}
function refreshPremiumBadge(){
 const stats=document.getElementById('premiumStatsBtn');
 if(stats)stats.hidden=!lumenUser||qaActive||!premiumSurfaceVisible({state:commerce.state,feature:'stats',activated:premiumActivated()});
 const el=document.getElementById('premiumBadge');if(!el)return;
 const st=commerce.state,show=!!st.premium&&(st.config.premiumEnabled||st.preview);
 el.hidden=!show;if(show){el.textContent=t('premium.badge');el.setAttribute('aria-label',t('premium.badgeLabel'))}
}
function ensureAttemptStarted(){
 if(socialChallenge?.daily&&socialChallenge.deferOfficial){
  void startV2Official();return false;
 }
 let a=attemptEngine.snapshot();if(a?.state!==ATTEMPT_STATES.READY)return true;
 const quotaGate=premiumQuotaGate();
 if(quotaGate&&!quotaGate.allowed){journal().limitBlock(quotaGate.reason==='replay_limit'?'replay':'new');showQuotaLimit(quotaGate);return false}
 // Promotion only: an already qualifying run is never demoted here.
 if(!a.qualifying&&!socialChallenge&&currentBadgeQualification()){a=attemptEngine.requalify(true);updateBadgeQualificationStatus()}
 if(a.qualifying&&!canonicalActiveQuest){
  if(markQualifiedStart(lumenProgress,levelIndex,{day:localCalendarDay(),at:new Date().toISOString()}))saveLumenProgress();
 }
 attemptEngine.start();
 if(socialChallenge?.guestEligible)void beginGuestDaily();
 const started=attemptEngine.snapshot();
 recordQuotaAttempt(quotaGate,started);
 if(started?.qualifying&&!socialChallenge)recordQualifyingStart(localStorage,qualificationOwner(),activeQuest().id,started.startedAt);
 if(started?.rankingVersion===1&&!socialChallenge&&!learningReplayActive()){
  const quest=activeQuest(),begin=()=>rankingClient.begin(quest,started).then(result=>{if(result?.eligible===false)demoteForServerWindow(started.attemptId)}).catch(()=>{});
  // #1294: a guest's ranked attempt opens its ranking session first (switch on only),
  // on every quest of the campaign since #1365.
  if(!lumenUser&&!qaActive&&guestRanking)void guestRanking.ensure().then(g=>{if(g&&guestRankingSession()){void sendAcquisition().catch(()=>{});return begin()}if(!g)guestJourney.error('session')});
  else void begin();
 }
 trackAttemptEvent("attempt_started",{entry_point:attemptMode()});
 return true;
}
async function startV2Official(){
 const challenge=socialChallenge;
 if(!challenge?.deferOfficial||challenge.startPending)return;
 challenge.startPending=true;
 challenge.startOperation??='daily-'+challenge.day+'-'+crypto.randomUUID();
 // The grid only appears once the server has opened the official attempt: the first
 // touch is acknowledged at once, so that nobody has to tap again and again.
 updateAttemptUI();
 const begin=()=>withTimeout(challenge.catchup?dailyClient.catchupBegin(challenge.day,challenge.startOperation):dailyClient.begin(challenge.startOperation));
 try{
  // One quiet second try: the same operation id never opens a second attempt.
  const result=await begin().catch(async()=>{
   await new Promise(resolve=>setTimeout(resolve,800));
   if(socialChallenge!==challenge)throw Error('daily_left');
   return begin();
  });
  if(socialChallenge!==challenge||challenge.attemptOwner!==lumenUser?.id)return;
  if(result.day!==challenge.day||result.status!=='started'){
   returnV2DailyResult();return;
  }
  Object.assign(challenge,{deferOfficial:false,operation_id:result.operation_id,started_at:result.started_at});
  if(!challenge.catchup)rememberDailyMark(DAILY_STARTED_KEY,challenge.day);
  if(ensureAttemptStarted()){document.getElementById('attemptMask').hidden=true;clock();updateAttemptUI()}
 }catch{if(socialChallenge===challenge)showRewardToast(t('daily.submitError'))}
 finally{challenge.startPending=false;if(socialChallenge===challenge)updateAttemptUI()}
}
function persistAttemptBoard(){attemptEngine.updateBoard(state)}

const board=document.getElementById("board"),msg=document.getElementById("msg");
// « Quête réussie. » / « Constellation complète » is written larger than the other board
// messages; any other text written later in the same place goes back to the usual size.
let solvedMessageText=null;
if(msg&&typeof MutationObserver==='function')new MutationObserver(()=>msg.toggleAttribute('data-solved',!!solvedMessageText&&msg.textContent===solvedMessageText))
 .observe(msg,{childList:true,characterData:true,subtree:true});
let hiCells=[];
const {validateGuardians,key,solutions,isAutoCross,verificationErrors,guardianConflicts,conflictMessage,simpleForcedPlacement,proofEngine,directMissingCross,playerError,guardianOnlyState,guidedConflictForAction}=createGameEngine(()=>({n,puz,state}),()=>false,(key,params)=>()=>{
 const {row,column}=params;
 return t(key,row===undefined?params:{...params,cell:t("hint.cell",{row,column})});
});
function currentQuestLimit(){return extendedQuestLimit(lumenEntitlements,lumenProgress,attemptEngine.snapshot())}
function currentQuestPosition(){return Math.min(extendedSequentialCount(lumenProgress.solved),currentQuestLimit()-1)}
function legacyIndexForActiveChallenge(challenge){const quest=resolveChallengeQuest(challenge);return quest.legacyIndex??0}
// The same catalogue policy protects historical continuation and map access.
function historicalContinuationAllowed(index){
 const quest=canonicalQuestForLegacy(index);
 const first=canonicalNextUnsolved(lumenProgress.solved,lumenProgress.canonicalQuestState||{});
 return !!quest&&!lumenProgress.solved?.[index]&&!!first&&quest.ordinal>first.ordinal&&questIsAccessible(index);
}
function offlineQuestAccessContext(){
 // Persist proof only after this page completed verified cloud hydration.
 if(navigator.onLine!==false&&cloudProfileReady&&verifiedOfflineOwnerId===lumenUser?.id)rememberVerifiedOfflineOwner(localStorage,verifiedOfflineOwnerId,Date.now(),cloudProfileBaseline);
 return {offline:navigator.onLine===false,verifiedSession:!!lumenUser&&(verifiedOfflineOwnerId===lumenUser.id||isVerifiedOfflineOwner(localStorage,lumenUser.id,{offline:navigator.onLine===false}))};
}
function questIsAccessible(index){
 return legacyQuestAccess(index).status==='ready';
}
function legacyQuestAccess(index,as={}){
 return canonicalCampaignQuestDecision(canonicalQuestForLegacy(index),navigationProgress(),{
  entitlements:adventureAccessEntitlements(),entitlementsState:adventureEntitlementsState(),attempt:campaignAccessAttempt(),signedIn:qaActive||!!lumenUser,accountPending:accountPending(),cloudReady:qaActive||cloudProfileReady,confirmedReplay:confirmedReplayAllowed(canonicalQuestForLegacy(index)),...offlineQuestAccessContext(),...as
 });
}
function choose(playReviewQuestId=null){if(canonicalActiveQuest){puz={reg:canonicalActiveQuest.reg,sol:canonicalActiveQuest.sol,audit:canonicalActiveQuest.audit,difficulty:canonicalActiveQuest.difficulty};n=puz.reg.length;return}
 // #883: a challenge pins one exact grid. The campaign bound would silently swap
 // a locked Adventure's challenged quest for another one; access stays isolated
 // because challenge attempts never open an Adventure (hasPackAccess).
 levelIndex=socialChallenge?Math.max(0,levelIndex):Math.max(0,Math.min(levelIndex,currentQuestLimit()-1));
 if(!socialChallenge&&canonicalQuestForLegacy(levelIndex)?.id!==playReviewQuestId&&!questIsAccessible(levelIndex)){
  while(levelIndex>0&&!questIsAccessible(levelIndex))levelIndex--;
  replayMode=!!lumenProgress.solved[levelIndex];
 }
 const resolved=playableQuest(levelIndex);if(!resolved)throw new Error("Missing campaign quest "+levelIndex);puz=resolved.source==="generated"?{reg:resolved.reg,sol:resolved.sol,audit:resolved.audit,difficulty:resolved.difficulty}:resolved.size===6?CAT["6"][CAMPAIGN6_ORDER[CAMPAIGN_SIZE_SCHEDULE[levelIndex][1]]]:CAT[String(resolved.size)][CAMPAIGN_SIZE_SCHEDULE[levelIndex][1]];
 // #650: an explicit legacy grid revision replaces the historical CAT board.
 const revised=canonicalQuestForLegacy(levelIndex);if(revised?.gridRevision&&revised.legacyIndex===levelIndex)puz={...puz,reg:revised.reg,sol:revised.sol};
 n=puz.reg.length;last[n]=levelIndex}
function loadPuzzle(playReviewQuestId=null,filtered=false){
 badgeJourney=filtered?{questId:activeQuest().id}:null;
 init(playReviewQuestId);
}
function startLearningReplay(){
 if(socialChallenge)return;
 if(learningReplayReturn===null)learningReplayReturn={levelIndex,replayMode,canonicalQuest:canonicalActiveQuest};
 learningReplayReturn.active=true;canonicalActiveQuest=null;levelIndex=0;replayMode=true;loadPuzzle();
}
function learningReplayActive(){return !!(learningReplayReturn&&learningReplayReturn.active)}
function finishLearningReplay(){
 const back=learningReplayReturn||{levelIndex:Math.min(sequentialSolvedCount,campaignQuestCount()-1),replayMode:false};
 canonicalActiveQuest=back.canonicalQuest??null;
 learningReplayReturn=null;levelIndex=back.levelIndex;replayMode=levelIndex<=1&&lumenProgress.solved?.[levelIndex]?true:!!back.replayMode;
 document.getElementById("undo").disabled=false;document.getElementById("hint").disabled=false;document.getElementById("autoCross").disabled=false;
 learningTip=null;
 const learnCard=document.getElementById("scriptedLearn"),learnSkip=document.getElementById("learningSkip");
 if(learnCard)learnCard.hidden=true;if(learnSkip)learnSkip.hidden=true;
 loadPuzzle();
 if(learnCard)learnCard.hidden=true;if(learnSkip)learnSkip.hidden=true;
 board.classList.remove("scripted-board","learning-guided");
 refreshJourney();
}

// #1008: one row of four two-line buttons (icon and cost above a short label).
// The accessible name keeps the full wording, cost included.
function renderActionButton(button,icon,cost,label,name,title){
 if(!button)return;
 const top=document.createElement('span');top.className='action-top';top.setAttribute('aria-hidden','true');top.append(icon+' ');
 const small=document.createElement('small');small.textContent=cost;top.append(small);
 const text=document.createElement('span');text.className='action-label';text.textContent=label;
 button.replaceChildren(top,text);button.setAttribute('aria-label',name);button.title=title;
}
function updateHintButton(){renderActionButton(document.getElementById("hint"),'💡','+15 s',t("board.hintShort"),t("board.hint"),t("board.hintTitle"))}
function updateVerifyButton(){renderActionButton(document.getElementById("verify"),'✓','+5 s',t("board.verifyShort"),t("board.verify"),t("board.verifyTitle"))}

function verificationHappyCopy(){
 const q=state.flat().filter(v=>v===2).length;
 if(q<=2)return t("board.checkStart");
 if(q>=n-2)return t("board.checkAlmost");
 return t("board.checkCorrect");
}
function showVerificationSuccess(){
 const copy=verificationHappyCopy(),overlay=document.getElementById("verifyCelebration");
 board.classList.add("verify-ok");board.querySelectorAll(".cell .lumen-orb").forEach(o=>o.parentElement.classList.add("verify-ok"));
 overlay.innerHTML='<div class="verify-check">✓</div>'+[['-120px','-90px'],['120px','-75px'],['-135px','70px'],['135px','80px'],['0px','-130px']].map(([x,y])=>'<span class="verify-spark" style="--sx:'+x+';--sy:'+y+'">✦</span>').join("");
 overlay.hidden=false;msg.textContent="✓ "+copy;
 setTimeout(()=>{overlay.hidden=true;overlay.innerHTML="";board.classList.remove("verify-ok");board.querySelectorAll(".cell").forEach(x=>x.classList.remove("verify-ok"))},1350);
}
function verificationErrorCopy(errors){
 const guardians=errors.filter(error=>error.kind==="guardian").length, exclusions=errors.length-guardians;
 const copy=[t("board.checkErrors",{count:errors.length})];
 if(guardians)copy.push(t("board.checkGuardians",{count:guardians}));
 if(exclusions)copy.push(t("board.checkExclusions",{count:exclusions}));
 return copy.join(" ");
}
function showVerificationErrors(errors){
 verifyPending=errors;errors.forEach(e=>guidedCell(e.r,e.c)?.classList.add("verify-error"));
 document.getElementById("verifyCopy").textContent=verificationErrorCopy(errors);
 document.getElementById("scriptedLearn").hidden=true;showAssistCard("verifyCard");board.setAttribute("aria-disabled","true");
}
function runVerification(){
 if(celebrated||guidedPending||verifyPending||scriptedLearningActive())return;
 clearHintDisplay();
 showLearningTip("verify",'tipVerify');
 verifyUsesThisGame++;
 attemptEngine.recordAssistanceUse('verify',verifyUsesThisGame);
 attemptEngine.markAssistance();
 const errors=verificationErrors();
 trackAttemptEvent("verify_used",{verify_number:verifyUsesThisGame,incorrect_choices:errors.length});
 if(errors.length){mistakesThisGame++;showVerificationErrors(errors);errorSound();updateLiveReward(state.flat().filter(v=>v===2).length)}
 else showVerificationSuccess();
}
function fixVerificationErrors(){
 if(!verifyPending)return;
 hist.push(state.map(x=>x.slice()));verifyPending.forEach(e=>state[e.r][e.c]=0);verifyPending=null;
 document.getElementById("verifyCard").hidden=true;document.getElementById("verify").focus({preventScroll:true});board.removeAttribute("aria-disabled");msg.textContent=t("board.checkCleared");render();
}
let learningStage="place",learningTip=null,learningTipSeen=new Set();
const onboardingPreferences=createOnboardingPreferences({storage:localStorage,getOwner:()=>lumenUser?.id,prefix:qaKey('lumenOnboardingV1')});
let onboardingPreferenceOwner=null;
function refreshOnboardingPreferenceOwner(){
 const owner=lumenUser?.id??null;
 if(!state||!puz||socialChallenge||learningReplayActive()||owner===onboardingPreferenceOwner||owner&&(!cloudProfileReady||localStorage.getItem('lumenCloudOwnerId')!==owner))return;
 // Session restoration may retain the already displayed run. Refresh only its
 // presentation controls after the verified owner changes, never its attempt.
 learningTip=null;configureLearningMode();applyQuestRestrictions();
 maybeShowContextualLesson();render();
}
function autoMarkingLessonRequired(){return false}
function finishAutoMarkingLesson(){
 lumenProgress.autoCrossUnlockSeen=1;saveLumenProgress();
 configureLearningMode();applyQuestRestrictions();
 document.getElementById('autoCrossWrap').classList.remove('onboarding-control-focus');
 document.getElementById('autoCross').removeAttribute('aria-describedby');
 document.getElementById('board').removeAttribute('aria-disabled');
 learningTip=null;updateScriptedLearning();
}
function maybeShowContextualLesson(){
 if(socialChallenge||replayMode||learningReplayActive())return;
 if(autoMarkingLessonRequired()){
  if(!document.getElementById('autoCross').checked){finishAutoMarkingLesson();return}
  learningTip='manual';
  document.getElementById('autoCrossWrap').classList.add('onboarding-control-focus');
  document.getElementById('autoCross').setAttribute('aria-describedby','scriptedLearnCopy');
  document.getElementById('board').setAttribute('aria-disabled','true');
  for(const id of ['undo','hint','verify'])document.getElementById(id).disabled=true;
  updateScriptedLearning();return;
 }
 const lessons={
  2:['drag','tipDrag'],
  4:['hold','tipHold']
 };
 const lesson=lessons[activeQuestOrdinal()];
 if(lesson&&!onboardingPreferences.seen(lesson[0])){
  onboardingPreferences.markSeen(lesson[0]);learningTip=lesson[1];updateScriptedLearning();
 }
}
// Display only (live goals, countdown): the rule ignores how many quests are unlocked (#529),
// so neither the clock tick nor a move reads the whole catalogue. Rewards have their own path.
function activePerformanceEligibility(){return performanceEligibility(activeQuestOrdinal()-1)}
function learningQuestActive(){return (questLearningRules(activeQuestOrdinal()).scripted||learningReplayActive()&&activeQuestOrdinal()===2)&&!socialChallenge&&(!replayMode||learningReplayActive())}
// #1317: the whole tutorial quest, until the player skips it.
function tutorialQuestActive(){return learningQuestActive()&&!(skipFirstGridTutorial&&!learningReplayActive())}
function currentLearningStep(){return activeQuestOrdinal()===2?dragLearningStep(puz,state):learningStep(puz,state)}
function scriptedLearningActive(){return tutorialQuestActive()&&!!state&&currentLearningStep().phase!=="complete"}
function learningMarkAllowed(r,c){const step=currentLearningStep();return step.phase!=="place"&&learningAllows(step,r,c)}
function scriptedAllowsGuardian(r,c){const step=currentLearningStep();return step.phase==="place"&&learningAllows(step,r,c)}
function learningDragAllowed(){if(autoMarkingLessonRequired()&&document.getElementById('autoCross').checked)return false;return !scriptedLearningActive()||["reuse","drag","practice"].includes(currentLearningStep().phase)}
// #687: on phones the learning coach sits above the board, never over it.
// #690: one reserve for the whole lesson (its longest step), so the board keeps
// the same size on every step. The board only shrinks by what the reserve
// pushes past the screen bottom: unused space below the actions is used first.
const COACH_MIN_BOARD=180,COACH_GAP=8;
let coachLayout=null;
function clearCoachAboveBoard(){
 const wrap=document.getElementById("learningBoardWrap");if(!wrap?.classList||!wrap.style?.removeProperty)return;
 wrap.classList.remove("coach-above");wrap.style.removeProperty("--coach-height");wrap.style.removeProperty("--coach-board-size");
}
function coachBoardSize(natural,overflow){return Math.floor(Math.min(natural,Math.max(COACH_MIN_BOARD,natural-Math.max(0,overflow))))}
function coachLessonTexts(){
 const coarse=typeof matchMedia==="function"&&matchMedia("(pointer:coarse)").matches;
 if(activeQuestOrdinal()===2)return [[0],[1]].flatMap(v=>[learningCopy({dragLesson:true,phase:"place"},[v],coarse,t),learningCopy({dragLesson:true,phase:"drag"},[v],coarse,t)]);
 const texts=[];
 for(const number of [1,2,3,4])for(const v of [0,1])texts.push(learningCopy({phase:"place",number,target:[0,0]},[[v]],coarse,t));
 for(const phase of ["row","column","neighbors","territory","reuse","drag","practice"])texts.push(learningCopy({phase},[[0]],coarse,t));
 for(const group of ["row","column","neighbors","territory"])texts.push(learningCopy({phase:"reuse",group},[[0]],coarse,t));
 return texts;
}
function measureCoachReserve(card){
 const title=document.getElementById("scriptedLearnTitle"),copy=document.getElementById("scriptedLearnCopy");
 const saved=[title.textContent,copy.textContent];
 let reserve=Math.ceil(card.getBoundingClientRect().height);
 for(const text of coachLessonTexts()){
  title.textContent=text.title;copy.textContent=text.copy;
  reserve=Math.max(reserve,Math.ceil(card.getBoundingClientRect().height));
 }
 [title.textContent,copy.textContent]=saved;
 return reserve;
}
// Content coordinates: short screens may scroll the header out of view (and
// bring it back for help), so every ancestor scroll offset is neutralised.
function coachStackBottom(){
 const core=document.querySelector(".game-core");let offset=scrollY||0;
 for(let el=core?.parentElement;el&&el!==document.documentElement;el=el.parentElement)offset+=el.scrollTop||0;
 return offset+Math.max(core.getBoundingClientRect().bottom,document.querySelector(".actions").getBoundingClientRect().bottom);
}
function placeCoachAboveBoard(card){
 const wrap=document.getElementById("learningBoardWrap");
 for(const key of ["position","left","top","width","transform","maxHeight","overflowY"])card.style[key]="";
 clearCoachAboveBoard();
 const key=innerWidth+"x"+innerHeight+":"+activeQuestOrdinal();
 const natural=board.getBoundingClientRect().width,before=coachStackBottom();
 wrap.classList.add("coach-above");
 if(coachLayout?.key!==key)coachLayout={key,reserve:0};
 // Only the reserve is remembered: a later contextual tip longer than the
 // lesson grows it once. The board size is derived from it on every placement,
 // so it is identical across steps yet follows real layout changes around it.
 coachLayout.reserve=coachLayout.reserve?Math.max(coachLayout.reserve,Math.ceil(card.getBoundingClientRect().height)):measureCoachReserve(card);
 wrap.style.setProperty("--coach-height",coachLayout.reserve+"px");
 // The surrounding stack may re-centre when the board shrinks, so a smaller
 // board does not give back its full height: converge in a few measured steps.
 const limit=Math.max(innerHeight-COACH_GAP,before);
 let size=Math.floor(natural);
 for(let i=0;i<6;i++){
  wrap.style.setProperty("--coach-board-size",size+"px");
  const next=coachBoardSize(size,coachStackBottom()-limit);
  if(next===size)break;size=next;
 }
 wrap.style.setProperty("--coach-board-size",size+"px");
}
function positionLearningCoach(){
 const card=document.getElementById("scriptedLearn");
 if(card.hidden){clearCoachAboveBoard();return}
 // #749: every width uses the phone layout, so the coach always sits above the board.
 placeCoachAboveBoard(card);
}
window.addEventListener("resize",()=>requestAnimationFrame(positionLearningCoach));
// #690: controls around the board can appear after placement (attempt controls
// and progress once the timer starts). Re-fit the phone coach layout then; the
// lesson steps themselves never change these sizes.
if(typeof ResizeObserver==="function"){
 const coachSurroundings=new ResizeObserver(()=>{if(document.getElementById("learningBoardWrap")?.classList.contains("coach-above"))requestAnimationFrame(positionLearningCoach)});
 for(const element of [document.querySelector(".app"),...(document.querySelector(".game-core")?.children??[])])if(element&&element.id!=="learningBoardWrap")coachSurroundings.observe(element);
}
// Fit the game stack before assistance opens, including room for dismissal.
// The ordinary quest budget remains the upper bound for the square board.
const challengeBanner=document.getElementById("challengeBanner");
function fitGameBoard(){
 const app=document.querySelector(".app"),grid=document.getElementById("board");
 app.classList.remove('game-board-fitted');
 app.style.removeProperty("--fitted-board-size");
 const style=getComputedStyle(challengeBanner);
 const space=challengeBanner.hidden?0:challengeBanner.getBoundingClientRect().height+parseFloat(style.marginTop)+parseFloat(style.marginBottom);
 app.style.setProperty("--challenge-banner-space",`${space}px`);
 // The scripted coach reserves space for its longest step and owns its board size.
 if(grid.closest("#learningBoardWrap.coach-above"))return;
 const appStyle=getComputedStyle(app);
 const available=Math.min(innerHeight,app.getBoundingClientRect().bottom)-parseFloat(appStyle.paddingBottom);
 const helpMinimum=parseFloat(appStyle.getPropertyValue('--assist-min-height'));
 const core=document.querySelector('.game-core'),actions=core.querySelector('.actions');
 const overflow=()=>Math.max(core.getBoundingClientRect().bottom,actions.getBoundingClientRect().bottom,grid.getBoundingClientRect().bottom+helpMinimum)-available;
 if(overflow()<=0)return;
 let size=Math.floor(grid.getBoundingClientRect().width);
 app.classList.add('game-board-fitted');
 for(let i=0;i<6;i++){
  app.style.setProperty('--fitted-board-size',size+'px');
  const next=Math.max(1,Math.floor(size-Math.max(0,overflow())));
  if(next===size)break;
  size=next;
 }
 app.style.setProperty('--fitted-board-size',size+'px');
}
const gameLayoutObserver=new ResizeObserver(()=>requestAnimationFrame(fitGameBoard));
gameLayoutObserver.observe(challengeBanner);
gameLayoutObserver.observe(document.querySelector(".app"));
gameLayoutObserver.observe(document.querySelector(".actions"));
gameLayoutObserver.observe(document.querySelector(".game-core"));
window.addEventListener("resize",()=>requestAnimationFrame(fitGameBoard));
function showLearningTip(id,lesson){
 if(socialChallenge||!((activeQuestOrdinal()===1&&learningQuestActive())||(activeQuestOrdinal()===2&&!replayMode))||learningTipSeen.has(id)||onboardingPreferences.seen('context:'+id))return;
 onboardingPreferences.markSeen('context:'+id);
 learningTipSeen.add(id);learningTip=lesson;updateScriptedLearning();
}
function updateScriptedLearning(){
 const card=document.getElementById("scriptedLearn"),wrap=document.getElementById("learningBoardWrap");if(!card)return;
 const skip=document.getElementById("learningSkip");
 if(replayMode&&!learningReplayActive()){
  learningTip=null;learningStage="complete";board.dataset.learningStage=learningStage;
  card.hidden=true;if(skip)skip.hidden=true;
  board.classList.remove("scripted-board","learning-guided");
  board.querySelectorAll(".cell").forEach(cell=>cell.setAttribute("aria-disabled","false"));
  return;
 }
 const guided=scriptedLearningActive(),step=guided?currentLearningStep():null;
 learningStage=step?.phase||"complete";
 board.dataset.learningStage=learningStage;
 board.classList.remove("scripted-board");board.classList.toggle("learning-guided",guided);
 board.querySelectorAll(".cell").forEach(cell=>{
  cell.classList.remove("scripted-focus","scripted-territory","scripted-dim","learning-source","learning-zone");
  const r=Number(cell.dataset.row),c=Number(cell.dataset.col),allowed=guided&&learningAllows(step,r,c);
  cell.classList.toggle("coach-dim",guided&&!allowed&&(step.territory===undefined||puz.reg[r][c]!==step.territory));
  cell.classList.toggle("coach-zone",guided&&(allowed||(step.territory!==undefined&&puz.reg[r][c]===step.territory)));
  cell.classList.toggle("coach-target",guided&&step.number===1&&allowed);
  cell.setAttribute("aria-disabled",guided&&!allowed?"true":"false");
 });
 wrap.classList.remove("is-learning");
 const blocked=celebrated||!!guidedPending||!!verifyPending;
 card.hidden=blocked||(!guided&&!learningTip);
 document.getElementById("learningCoachDismiss").hidden=guided||autoMarkingLessonRequired();
 if(skip)skip.hidden=!((activeQuestOrdinal()===1&&!skipFirstGridTutorial&&!socialChallenge)||(learningReplayActive()&&tutorialCompletedProof()));
 if(activeQuestOrdinal()<=QUEST_MILESTONES.skyTourAfter&&!socialChallenge)for(const id of ["undo","hint","verify"])document.getElementById(id).disabled=guided;

 if(card.hidden){clearCoachAboveBoard();return}
 renderLearningCopy(step);
}
function renderLearningCopy(step){
 document.getElementById("learningCoachDismiss").setAttribute("aria-label",t('learning.dismiss'));
 const skip=document.getElementById("learningSkip");
 if(skip)skip.textContent=activeQuestOrdinal()===1&&!skipFirstGridTutorial?t('learning.skip'):t('learning.exit');
 const text=step?learningCopy(step,state,matchMedia("(pointer:coarse)").matches,t):lessonText(t,learningTip);
 document.getElementById("scriptedLearnTitle").textContent=text.title;
 document.getElementById("scriptedLearnCopy").textContent=text.copy;
 requestAnimationFrame(positionLearningCoach);
}
function finishManualLearningMarks(){updateScriptedLearning();return true}
function handleLearningTap(event){
 if(firstWelcome?.active)return;
 if(autoMarkingLessonRequired()&&document.getElementById('autoCross').checked&&event.target?.closest?.('#board,#attemptMask')){event.preventDefault();event.stopImmediatePropagation();document.getElementById('autoCross').focus();return}
 if(!scriptedLearningActive())return;
 const target=event.target instanceof Element?event.target:null;if(!target)return;
 if(document.querySelector('#mapModal:not([hidden]),#rulesModal:not([hidden]),#feedbackModal:not([hidden]),#tutorialOverlay:not([hidden]),#badgeRulesModal:not([hidden])'))return;
 // Learning restrictions apply to gameplay, never to account dialogs or other controls
 // (#711: the full-screen signed-out and account-switch layers sit above the board).
 if(target.closest("#installOptin,#accountOptin,#signedOutScreen,#accountSwitchHold,#authLinkResult,#passwordRecovery,#pwaWelcome,#mandatoryNickname,#erasedAccountNotice,#mobileAuthPopover,#mobileAccount,#lumenShareDialog,#skyRevealShareResult,#dailyIntro,#dailyResultModal,#dailyWeekModal,#friendsModal,#friendPickerModal,#socialHub,#myChallengesModal,#new,#tutorialHelp,#attemptPause,#attemptMask,#feedbackBtn,#learningSkip,#lumenConfirm,#abandonConfirm,#circlesModal,#openCircles"))return;
 if(target.closest("#board .cell"))return;
 if(target.closest('#openSky')&&lumenUser&&!qaActive)void openPlayReviewMapFromLearning();
 event.preventDefault();event.stopImmediatePropagation();
}

function maybeShowManualCrossTip(){
 let seen=false;try{seen=localStorage.getItem("lumenManualCrossTipSeen")==="1"}catch(_){}
 if(seen)return;const tip=document.getElementById("manualCrossTip");if(tip)tip.hidden=false;
}
function closeManualCrossTip(){const tip=document.getElementById("manualCrossTip");if(tip)tip.hidden=true;try{localStorage.setItem("lumenManualCrossTipSeen","1")}catch(_){}}
function guidedErrorsEnabled(){const g=document.getElementById("guidedErrors");return !!(g&&g.checked)}
let guidedPending=null,guidedDeferred=null;

function guidedCell(r,c){return board.querySelector('.cell[data-row="'+r+'"][data-col="'+c+'"]')}
const assistCards=['guidedCard','hintCard','verifyCard'].map(id=>document.getElementById(id));
// #1098: in V2 an open hint never blocks the board: the player's touch on the grid
// closes it and is played in the same gesture (V1 keeps its explicit close).
function hintBlocksBoard(){
 const card=document.getElementById('hintCard');
 if(!card||card.hidden)return false;
 card.hidden=true;
 return false;
}
function positionAssistCard(card){
 const viewport=window.visualViewport,visibleTop=viewport?.offsetTop??0,visibleLeft=viewport?.offsetLeft??0;
 // #830: in the short-landscape two-column layout the grid fills the height;
 // the card takes the command row's place (hidden meanwhile, #791) instead.
 const commands=window.matchMedia?.('(orientation:landscape) and (max-height:500px)').matches?board.closest('.game-core')?.querySelector(':scope>.actions'):null;
 const anchor=commands?.getBoundingClientRect();
 const top=Math.max(anchor?anchor.top:board.getBoundingClientRect().bottom,visibleTop);
 const bottom=visibleTop+(viewport?.height??innerHeight);
 const bounds=anchor||board.closest('.game-core').getBoundingClientRect();
 const left=Math.max(bounds.left,visibleLeft);
 const right=Math.min(bounds.right,visibleLeft+(viewport?.width??innerWidth));
 card.style.setProperty('--assist-left',left+'px');
 card.style.setProperty('--assist-width',Math.max(0,right-left)+'px');
 card.style.setProperty('--assist-top',top+'px');
 card.style.setProperty('--assist-space',Math.max(0,bottom-top)+'px');
}
function showAssistCard(id){
 const card=document.getElementById(id);
 card.hidden=false;
 positionAssistCard(card);
 card.querySelector('button').focus({preventScroll:true});
}
function repositionAssistCards(){for(const card of assistCards)if(!card.hidden)positionAssistCard(card)}
const assistLayoutObserver=new ResizeObserver(repositionAssistCards);
assistLayoutObserver.observe(board);
assistLayoutObserver.observe(board.closest('.game-core'));
window.addEventListener('resize',repositionAssistCards);
window.addEventListener('scroll',repositionAssistCards,{passive:true});
window.visualViewport?.addEventListener('resize',repositionAssistCards);
window.visualViewport?.addEventListener('scroll',repositionAssistCards);
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 const focused=document.activeElement;
 const card=assistCards.find(card=>!card.hidden&&(focused===document.body||card.contains(focused)));
 if(card?.id==='guidedCard'||card?.id==='hintCard'){e.preventDefault();card.querySelector('button').click()}
});
function drawGuidedLink(a,b){
 const ca=guidedCell(a[0],a[1]),cb=guidedCell(b[0],b[1]);if(!ca||!cb)return;
 const br=board.getBoundingClientRect(),ra=ca.getBoundingClientRect(),rb=cb.getBoundingClientRect();
 const x1=ra.left-br.left+ra.width/2,y1=ra.top-br.top+ra.height/2,x2=rb.left-br.left+rb.width/2,y2=rb.top-br.top+rb.height/2;
 const line=document.createElement("div");line.className="guided-link";line.style.left=x1+"px";line.style.top=y1+"px";line.style.width=Math.hypot(x2-x1,y2-y1)+"px";line.style.transform="rotate("+Math.atan2(y2-y1,x2-x1)+"rad)";board.appendChild(line);
}
function renderGuidedConflictCopy(){
 if(!guidedPending)return;
 const {r,c,info,introduceAssist}=guidedPending;
 const {title,explanation}=guidedConflictCopy(info,t);
 guidedCell(r,c)?.querySelector('.lumen-orb')?.setAttribute('aria-label',t('guided.attempt'));
 document.getElementById('guidedTitle').textContent=title;
 document.getElementById('guidedCopy').textContent=introduceAssist?t('guided.introduction',{explanation}):explanation;
}
function showGuidedConflict(r,c,info,guestAcknowledged=false){
 if(!guestAcknowledged&&guestDailyAssistance('guided',()=>showGuidedConflict(r,c,info,true)))return;
 attemptEngine.markAssistance();
 attemptEngine.recordAssistanceUse('guided',(attemptEngine.snapshot()?.helpUses?.guided||0)+1);
 learningTip=null;document.getElementById("scriptedLearn").hidden=true;
 guidedPending={r,c,info};
 const attempt=guidedCell(r,c);if(!attempt)return;
 attempt.innerHTML='<span class="lumen-orb"></span>';attempt.classList.add("guided-attempt");
 if(info.cause){
  const cause=guidedCell(info.cause[0],info.cause[1]);if(cause)cause.classList.add("guided-cause");
  if(info.type==="row"){for(let x=Math.min(c,info.cause[1]);x<=Math.max(c,info.cause[1]);x++)guidedCell(r,x)?.classList.add("guided-path")}
  if(info.type==="col"){for(let y=Math.min(r,info.cause[0]);y<=Math.max(r,info.cause[0]);y++)guidedCell(y,c)?.classList.add("guided-path")}
  if(info.type==="region"){const g=puz.reg[r][c];for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(puz.reg[y][x]===g)guidedCell(y,x)?.classList.add("guided-region")}
  if(info.type==="touch")drawGuidedLink([r,c],info.cause);
 }
 guidedPending.introduceAssist=activeQuestOrdinal()<=QUEST_MILESTONES.skyTourAfter&&!learningTipSeen.has("assist");
 if(guidedPending.introduceAssist)learningTipSeen.add("assist");
 renderGuidedConflictCopy();
 showAssistCard("guidedCard");
 board.setAttribute("aria-disabled","true");
 try{recordGuidedDiagnostic('guided_error','ready','blocked')}catch{}
}
function clearGuidedConflict(){
 guidedPending=null;guidedDeferred=null;
 document.getElementById("guidedCard").hidden=true;
 board.removeAttribute("aria-disabled");
}
function closeGuidedConflict(){
 // The acknowledgment hides the explanation, but never releases an incorrect Guardian.
 const card=document.getElementById("guidedCard"),focused=card.contains(document.activeElement);
 card.hidden=true;if(focused)document.getElementById("undo").focus({preventScroll:true});
}
const guidedCorrectionClicks=createGestureClickSuppression();
function dismissGuidedOnAnyTap(e){
 guidedCorrectionClicks.clear();
 if(!guidedPending)return;
 const pending=guidedPending,cell=e.target.closest&&e.target.closest(".cell");
 if(cell&&!document.getElementById('guidedCard').hidden){e.preventDefault();e.stopPropagation();return}
 const sameAttempt=cell&&Number(cell.dataset.row)===pending.r&&Number(cell.dataset.col)===pending.c;
 if(!sameAttempt){
  // The triggering move was discarded: no other board move or modal dismissal can advance play.
  if(cell){e.preventDefault();e.stopPropagation()}
  return;
 }
 e.preventDefault();e.stopPropagation();
 hist.push(state.map(x=>x.slice()));
 state[pending.r][pending.c]=1;
 attemptEngine.clearWrongGuardianPending(pending.r+","+pending.c);
 guidedPending=null;guidedDeferred=null;
 document.getElementById("guidedCard").hidden=true;
 board.removeAttribute("aria-disabled");
 guidedCorrectionClicks.suppress(e,cell,cell.closest('.learning-board-wrap'));
 persistAttemptBoard();
 render();
}
document.addEventListener("pointerdown",dismissGuidedOnAnyTap,true);
document.addEventListener('click',e=>{
 if(guidedCorrectionClicks.consume(e)){e.preventDefault();e.stopImmediatePropagation()}
},true);
function configureLearningMode(){
 onboardingPreferenceOwner=lumenUser?.id??null;
 const rules=questLearningRules(activeQuestOrdinal());
 for(const id of ["undo","hint","verify"])document.getElementById(id).disabled=scriptedLearningActive();
 const cb=document.getElementById("autoCross"),wrap=document.getElementById("autoCrossWrap"),note=document.getElementById("learningNote"),guided=document.getElementById("guidedErrors"),gwrap=document.getElementById("guidedErrorsWrap");
 if(!cb||!wrap)return;wrap.classList.remove('onboarding-control-focus');
 cb.checked=false;cb.disabled=true;wrap.hidden=true;wrap.classList.remove("learning-locked");if(note){note.hidden=true;note.textContent=""}
 if(guided&&gwrap){
  let saved=null;try{saved=localStorage.getItem("lumenGuidedErrors")}catch(_){}
  gwrap.hidden=false;gwrap.classList.remove("learning-locked");
  if(rules.forcedGuided&&!replayMode){
   guided.checked=true;guided.disabled=true;gwrap.classList.add("learning-locked");
  }else if(rules.optionalGuided){
   guided.disabled=false;guided.checked=saved===null?true:saved==="on";
  }else{
   guided.disabled=false;guided.checked=saved==="on";
  }
 }
}
function applyQuestRestrictions(){
 const q=activeBonusChallenge(),cb=document.getElementById("autoCross"),wrap=document.getElementById("autoCrossWrap"),note=document.getElementById("learningNote"),hint=document.getElementById("hint");
 if(hint)hint.disabled=scriptedLearningActive();
 if(!q||lumenProgress.stars[q.id])return;
 if(q.noAuto){
  cb.checked=false;cb.disabled=true;wrap.classList.add("learning-locked");
  if(note){note.hidden=false;note.textContent=""}
 }
 if(q.type===2){
  // #1052: the button stays clickable; a click explains why no hint is given.
  if(note){note.hidden=false;note.textContent=t('challenge.clearNote')}
 }
}
function clearMindHintBlocked(){
 const q=activeBonusChallenge();
 return !!(q&&q.type===2&&!lumenProgress.stars[q.id]);
}
function setGuidedPreference(enabled){
 const guided=document.getElementById("guidedErrors");if(guided){guided.checked=enabled;guided.disabled=false}
 try{localStorage.setItem("lumenGuidedErrors",enabled?"on":"off")}catch(_){}
}
function finishAutonomyChoice(keepGuided){
 setGuidedPreference(!!keepGuided);lumenProgress.autonomySeen=1;saveLumenProgress();
 const o=document.getElementById("autonomyOverlay");if(o){o.hidden=true;o.style.display="none"}
 trackAttemptEvent("guided_autonomy_choice",{guided:!!keepGuided});
}
function maybeShowAutoCrossUnlock(){
 // The required quest-6 step uses the real checkbox, never a second modal.
}
function closeAutoCrossUnlock(){
 const o=document.getElementById('autoCrossUnlockOverlay');if(o){o.hidden=true;o.style.display='none'}
}
function maybeShowBadgeMilestone(){
 // Badge conditions are an optional contextual lesson, not a play gate.
}
function closeBadgeMilestone(){
 const o=document.getElementById("badgeUnlockOverlay");if(!o)return;
 if(o.dataset.kind==="speed")lumenProgress.speedBadgeIntroSeen=1;else {lumenProgress.fullBadgeIntroSeen=1;lumenProgress.autoCrossUnlockSeen=1;}
 saveLumenProgress();o.hidden=true;o.style.display="none";resumeGameClock();
}
function maybeShowAutonomy(){
 if(activeQuestOrdinal()!==QUEST_MILESTONES.autonomy||lumenProgress.autonomySeen)return;
 // #1365: since a guest reaches quest 11 without an account, the lesson waits for the
 // session to be known: an account restoring its profile sees it once that is done.
 if(!qaActive&&(authSessionPending||lumenUser&&!cloudProfileReady))return;
 const o=document.getElementById("autonomyOverlay");if(o){o.hidden=false;o.style.display="flex";pauseGameClock()}
}
function prepareQuestStart(){let q=activeBonusChallenge(),o=document.getElementById("questStart");questFailed=false;if(!q||lumenProgress.stars[q.id]){questStarted=true;o.hidden=true;return}questStarted=false;pauseGameClock();const shown=localizedChallenge(q);document.getElementById("questStartTitle").textContent=t('challenge.startTitle',{title:shown.title,level:localizedDifficultyLabel()});document.getElementById("questStartRule").textContent=(q.type===1?t('challenge.flashCopy',{seconds:q.seconds}):shown.copy)+" "+t('challenge.reward');o.hidden=false}
document.getElementById("questGo").onclick=()=>{document.getElementById("questStart").hidden=true;questStarted=true;clock();updateAttemptUI()};
// #945: engine difficulty labels are French reference values; display translates them.
function localizedDifficultyLabel(){return localizedDifficultyName(puz.difficulty?.label??qualifyDifficulty(puz).label)}
function localizedDifficultyName(label){
 const difficultyKey={
  Facile:'board.difficultyEasy',Intermédiaire:'board.difficultyIntermediate',
  Difficile:'board.difficultyHard',Avancé:'board.difficultyAdvanced',
  Expert:'board.difficultyExpert',Maître:'board.difficultyMaster'
 }[label];
 return DIFFICULTY_LABELS.includes(label)?t(difficultyKey):label;
}
// #945: quest challenge copy rendered in the player's language from the
// language-neutral fields (kind, type, seconds, noAuto); ids/rules unchanged.
function localizedChallenge(ch){
 if(!ch)return ch;
 if(ch.kind==='boss'){const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex),fallback=String(ch.title||'').replace(/^✹ Défi final · /,'');
  return {...ch,title:t('challenge.bossTitle',{name:constellationDisplayName(quest?.constellationId,t,fallback)}),copy:t('challenge.bossCopy')}}
 if(ch.kind==='mid')return {...ch,title:t('challenge.midTitle'),copy:t('challenge.midCopy')};
 if(ch.type===1)return {...ch,title:t('challenge.flashTitle'),copy:t(ch.noAuto?'challenge.flashCopyNoAuto':'challenge.flashCopy',{seconds:ch.seconds})};
 if(ch.type===2)return {...ch,title:t('challenge.clearTitle'),copy:t('challenge.clearCopy')};
 if(ch.type===3)return {...ch,title:t('challenge.celestialTitle'),copy:t('challenge.celestialCopy')};
 return ch;
}
function renderCampaignBoardCopy(){
 const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 const view=readQuestView(quest,lumenProgress,(quest?canonicalConstellationQuests(quest.constellationId):[]),CONTENT_CONSTELLATIONS);
 const level=localizedDifficultyLabel();
 const difficulty=t('board.difficultyStatus',{level});
 const name=localePreference?.locale&&localePreference.locale!=='fr'
  ?constellationDisplayName(view.constellationId,t,view.constellationName):view.constellationName;
 const mapLabel=document.getElementById('campaignMapLabel');
 if(mapLabel){
  mapLabel.textContent=t('board.campaignTitle',{quest:view.ordinal,name,position:view.position,total:view.total,difficulty:level});
  mapLabel.title=difficulty;
 }
 document.getElementById('difficulty').textContent=t('board.gridDifficulty',{size:n,difficulty});
}
function init(playReviewQuestId=null){clearChallengeInvite();clearFriendsShare();document.getElementById('successRetry').textContent=t('board.retry');setLearningReplaySuccessMode(false);document.getElementById("successNew").textContent=t("board.nextQuest");updateLearningSuccessCTA();learningTip=null;learningTipSeen=new Set();learningStage="place";badgesIntroShown=false;choose(playReviewQuestId);configureLearningMode();applyQuestRestrictions();maybeShowBadgeMilestone();maybeShowAutoCrossUnlock();maybeShowAutonomy();renderCampaignBoardCopy();state=Array.from({length:n},()=>Array(n).fill(0));hist=[];hi=null;proofs={};halfRewardShown=false;lastPlacedCount=0;hintStage=0;hintFocus=null;hiCells=[];const hintCard=document.getElementById("hintCard");if(hintCard)hintCard.hidden=true;celebrated=false;hintUsesThisGame=0;mistakesThisGame=0;verifyUsesThisGame=0;verifyPending=null;guidedDeferred=null;autoUsedThisGame=!!document.getElementById("autoCross")?.checked;render();if(board.children.length!==n*n){console.error("LUMEN board render invariant failed",{n,cells:board.children.length});render()}updateHintButton();updateVerifyButton();document.getElementById("verifyCard").hidden=true;hideSuccess();start=Date.now();msg.textContent="";drawLevels();victoryClockFreeze=null;clearInterval(timer);timer=setInterval(clock,100);
 const restored=attemptEngine.restore({...(socialChallenge?{challengeId:socialChallenge.challenge_id}:{}),questId:canonicalActiveQuest?.id??levelIndex+1,mode:attemptMode(),gridRevision:activeQuest()?.gridRevision??0,questResetRevision:lumenProgress.canonicalQuestState?.[activeQuest()?.id]?.resetRevision??0});
 if(restored&&Array.isArray(restored.board)&&restored.board.length===n){state=restored.board.map(row=>row.slice());render()}else {
  const qualifying=currentBadgeQualification();
  attemptEngine.create({...(socialChallenge&&challengeResumeElapsedMs?{activeDuration:challengeResumeElapsedMs}:{}),questId:canonicalActiveQuest?.id??levelIndex+1,mode:attemptMode(),qualifying,challengeId:socialChallenge?.challenge_id||null,board:state,gridRevision:activeQuest()?.gridRevision??0,questResetRevision:lumenProgress.canonicalQuestState?.[activeQuest()?.id]?.resetRevision??0,persistBeforeStart:playReviewQuestId===null});
 }
 hintUsesThisGame=attemptEngine.snapshot()?.helpUses?.hint||0;verifyUsesThisGame=attemptEngine.snapshot()?.helpUses?.verify||0;updateHintButton();updateVerifyButton();
 trackCurrentPuzzleStart();clock();prepareQuestStart();updateAttemptUI();void refreshOfficialRecordLabel();updateScriptedLearning();maybeShowContextualLesson();updateBadgeQualificationStatus()}
function localizedBadgeCooldown(ms){
 return ms>0?t('badges.retryIn',{minutes:Math.ceil(ms/60000)}):'';
}
function unqualifiedAttemptCopy(remaining){
 return remaining?t('badges.unqualifiedWait',{wait:localizedBadgeCooldown(remaining)}):t('badges.unqualified');
}
function updateBadgeQualificationStatus(){
 const a=attemptEngine.snapshot(),label=document.getElementById('campaignMapLabel');
 if(!label||socialChallenge||!a)return;
 const old=label.querySelector('.badge-qualification-status');if(old)old.remove();
 const status=document.createElement('span');status.className='badge-qualification-status';
 status.style.cssText='display:block;font-size:0.75em;line-height:1.3;white-space:normal';
 status.textContent=a.qualifying?t('badges.qualifying'):unqualifiedAttemptCopy(questCooldownRemaining(activeQuest()));
 label.appendChild(status);
}
function drawLevels(){let e=document.getElementById("levels");e.innerHTML="";LEVELS.forEach(([name,x])=>{let b=document.createElement("button");b.className="level"+(x===n?" active":"");b.innerHTML=name+"<small>"+x+" × "+x+"</small>";b.onclick=()=>{n=x;init()};e.appendChild(b)})}
// #698: the shown and captured victory time freeze at local detection, never
// after network work. Official rules (penalties, badges, ranking) are unchanged.
let victoryClockFreeze=null;
function freezeVictoryClock(){
 if(victoryClockFreeze)return;
 const ms=attemptEngine.activeMs();
 victoryClockFreeze={ms,official:socialChallenge&&!socialChallenge.daily?Math.max(0,Math.floor(ms/1000)):attemptEngine.officialSeconds()};
 clearInterval(timer);clock();
}
function thawVictoryClock(){if(!victoryClockFreeze)return;victoryClockFreeze=null;clearInterval(timer);timer=setInterval(clock,100);clock()}
function activeGameMs(){return victoryClockFreeze?.ms??attemptEngine.activeMs()}
function activeGameSeconds(){return Math.max(0,Math.floor(activeGameMs()/1000))}
function clock(){
 if(!socialChallenge&&attemptEngine.snapshot()?.qualifying===false){
  const label=document.querySelector("#campaignMapLabel .badge-qualification-status");
  // #761: a run not yet started becomes qualifying as soon as the cooldown ends.
  if(attemptEngine.snapshot()?.state===ATTEMPT_STATES.READY&&currentBadgeQualification()){attemptEngine.requalify(true);updateBadgeQualificationStatus()}
  else if(label)label.textContent=unqualifiedAttemptCopy(questCooldownRemaining(activeQuest()));
 }
 const ms=activeGameMs(),s=Math.max(0,Math.floor(ms/1000));
 document.getElementById("time").textContent=formatDuration(victoryClockFreeze?victoryClockFreeze.official:socialChallenge&&!socialChallenge.daily?s:attemptEngine.officialSeconds());
 const cd=document.getElementById("speedCountdown"),fill=document.getElementById("speedCountdownFill"),targetMs=speedTargetSeconds(activeQuestOrdinal()-1)*1000,visualWindowMs=30000;
 if(cd){
  const remainingMs=targetMs-ms,show=!celebrated&&remainingMs<=visualWindowMs&&remainingMs>0&&activePerformanceEligibility().speed;
  cd.hidden=!show;cd.classList.toggle("speed-countdown-urgent",show&&remainingMs<=10000);
  // Jouer V2: the same remaining real seconds, read by the V2 « Rapidité · n s » line.
  const left=show?String(Math.ceil(remainingMs/1000)):'';if(cd.dataset.remaining!==left)cd.dataset.remaining=left;
  if(show&&fill)fill.style.transform="scaleX("+Math.max(0,Math.min(1,remainingMs/visualWindowMs))+")";else if(fill)fill.style.transform="scaleX(1)";
 }
 const q=activeBonusChallenge();
 if(q&&questStarted&&!lumenProgress.stars[q.id]){
  if(q.seconds!==null&&s>q.seconds)questFailed=true;
  if(q.type===2&&hintUsedInAttempt())questFailed=true;
  const copy=document.getElementById("challengeCopy");if(copy&&questFailed)copy.textContent=t('challenge.failed');
 }
}
function pauseGameClock(){
 const wasRunning=attemptEngine.snapshot()?.state===ATTEMPT_STATES.RUNNING;
 attemptEngine.pause();clock();
 if(wasRunning)guestDailyClock('pause');
}
function resumeGameClock(){
 const wasPaused=attemptEngine.snapshot()?.state===ATTEMPT_STATES.PAUSED;
 attemptEngine.resume();clock();
 if(wasPaused)guestDailyClock('resume');
}
// #925: top menus and in-game dialogs reuse this same pause while they are open.
// Mon ciel is a navigation destination, not a menu: its behaviour is unchanged.
const menuPause=createMenuPause({document,
 ids:['socialHub','friendsModal','friendPickerModal','myChallengesModal','circlesModal','mobileAuthPopover','dailyInfoPopover','rulesModal','feedbackModal','myReportsModal','groupRankingModal','lumenShareDialog','lumenConfirm','abandonConfirm'],
 running:()=>attemptEngine.snapshot()?.state===ATTEMPT_STATES.RUNNING,
 paused:()=>attemptEngine.snapshot()?.state===ATTEMPT_STATES.PAUSED,
 attemptId:()=>attemptEngine.snapshot()?.attemptId??null,
 pause:pauseGameClock,resume:resumeGameClock});
// Backgrounding pauses; returning never silently resumes, even when a menu closes later.
// #999: returning to the app re-reads challenges and friends at most every
// 3 minutes per account (opening Social always reads them immediately).
const SOCIAL_FOCUS_REFRESH_MS=3*60e3;let lastSocialFocusRefresh={owner:undefined,at:0};
function refreshSocialOnFocus(){const owner=lumenUser?.id||null,now=Date.now();if(owner===lastSocialFocusRefresh.owner&&now-lastSocialFocusRefresh.at<SOCIAL_FOCUS_REFRESH_MS)return;lastSocialFocusRefresh={owner,at:now};loadMyChallenges()}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"){pauseGameClock();menuPause.release()}else refreshSocialOnFocus()});
window.addEventListener("pagehide",()=>{pauseGameClock();menuPause.release()});

function displayedCellState(r,c){
 // 0 empty, 1 manual X, 2 diamond, 3 derived automatic X
 if(state[r][c]===2)return 2;
 if(state[r][c]===1)return 1;
 return isAutoCross(r,c)?3:0;
}

const LUMEN_APP_VERSION=appVersion();
let betaFeedback=null,myReports=null;
function openBetaFeedback(options={}){betaFeedback?.open(options)}
// #960: a « Report this problem » action for blocking errors, prefilled with the error code.
function reportProblemButton(errorCode,surface='error'){const b=document.createElement('button');b.type='button';b.className='report-problem';b.textContent=t('feedback.reportThis');b.onclick=()=>openBetaFeedback({kind:'bug',surface,errorCode,origin:b});return b}
// #1020/#960: the reports inbox (feedback-inbox.js) and the facts of the player table
// (one bounded lumen_admin_player_health read), kept for the player's summary card.
let adminInbox=null,adminHealth=null,adminPlayerNames=new Map();
function adminFeedbackInbox(owner,client){
 if(adminInbox?.owner===owner&&adminInbox.client===client)return adminInbox;
 const authorized=()=>lumenUser?.id===owner&&lumenSupabase===client&&hasInternalCapability('analytics_cockpit');
 const inbox=mountFeedbackInbox(document.getElementById('adminFeedbacks'),{rpc:(name,args)=>client.rpc(name,args),authorized,
  days:()=>Math.max(30,Number(document.getElementById('adminCockpitDays')?.value||30)),
  onPlayer:key=>{adminAnalytics?.navigate('players');void loadAdminTimeline(key);document.getElementById('adminTimeline')?.scrollIntoView({block:'nearest'})},
  onDossier:(host,{target,reference})=>mountSupportDossier(host,{client,owner,target,reference,authorized}),t});
 adminInbox={...inbox,owner,client};return adminInbox;
}
function showPlayerReports(key,label){
 adminAnalytics?.navigate('support');
 void adminInbox?.filterPlayer(key,label||adminPlayerNames.get(key)||key);
 document.getElementById('adminFeedbacks')?.closest('details')?.setAttribute('open','');
}
// #708: compact summary first (health, last quest, versions, check), details folded.
function renderAdminPlayerSummary(box,key){
 const facts=adminHealth?.players?.[key];if(!box)return;
 const model=playerHealth(facts,{t}),doc=box.ownerDocument,card=doc.createElement('section');card.className='admin-player-summary';card.dataset.health=model.state;
 const title=doc.createElement('h4');title.textContent=(adminPlayerNames.get(key)||t('admin.summary.player'))+' — '+model.icon+' '+model.label;card.append(title);
 const list=doc.createElement('ul');
 const line=(label,value)=>{const li=doc.createElement('li');const strong=doc.createElement('strong');strong.textContent=t(label)+' : ';li.append(strong,value);list.append(li)};
 const date=v=>v?new Date(v).toLocaleString(t('admin.dateLocale')):null;
 line('admin.summary.state',model.reasons.join(' · '));
 line('admin.summary.lastQuest',date(model.gameAt)||t('admin.summary.noQuest'));
 line('admin.summary.sync',model.devices?(model.pending?t('admin.summary.pending',{count:model.pending}):t('admin.summary.noPending')):t('admin.summary.notObserved'));
 line('admin.summary.web',model.web?t('admin.summary.seen',{version:model.web.version,date:date(model.web.at)}):t('admin.summary.unknown'));
 line('admin.summary.android',model.android?t('admin.summary.seen',{version:model.android.version,date:date(model.android.at)}):t('admin.summary.noNative'));
 line('admin.summary.check',model.observedAt?t('admin.summary.checkValue',{date:date(model.observedAt),freshness:model.freshness}):t('admin.summary.none'));
 line('admin.summary.lastSignIn',date(facts?.auth_at)||t('admin.summary.unknown'));
 card.append(list);
 if(model.reports.total){const b=doc.createElement('button');b.type='button';b.textContent=t('admin.summary.reports',{open:model.reports.open,total:model.reports.total});b.onclick=()=>showPlayerReports(key);card.append(b)}
 const details=doc.createElement('details');const summary=doc.createElement('summary');summary.textContent=t('admin.summary.details');details.append(summary);
 const dates=doc.createElement('div');dates.className='admin-player-dates';appendPlayerDates(dates,{},facts||undefined);details.append(dates);
 const devices=doc.createElement('pre');devices.textContent=JSON.stringify(facts?.devices||[],null,1);details.append(devices);card.append(details);
 box.prepend(card);
}
function adminEsc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function adminNumber(v){return new Intl.NumberFormat("fr-FR").format(Number(v)||0)}
function adminEventLabel(name){return ({session_start:"Ouverture",attempt_started:"Quête commencée",puzzle_start:"Quête commencée",attempt_completed:"Quête réussie",puzzle_complete:"Quête réussie",attempt_reset:"Réinitialisation",attempt_abandoned:"Abandon",hint_used:"Indice utilisé",verify_used:"Vérification",guided_intervention:"Contrôle guidé"}[name]||name)}
async function loadAdminTimeline(key){
 if(typeof key!=='string'||!key.startsWith('u:'))return;
 if(!lumenUser||!lumenSupabase||!hasInternalCapability('analytics_cockpit'))return;
 const owner=lumenUser.id,client=lumenSupabase,box=document.getElementById("adminTimeline"),request={};
 rememberSessionExpansion(box);
 box.cockpitRequest=request;box.cockpitPlayer=key;
 const authorized=()=>lumenUser?.id===owner&&lumenSupabase===client&&hasInternalCapability('analytics_cockpit')&&box.cockpitRequest===request;
 box.innerHTML="<p>Chargement…</p>";
 let response;try{response=await client.rpc("lumen_admin_player_sessions",{p_player_key:key})}catch(_){response={error:true}}
 if(!authorized())return;
 const {data,error}=response;
 if(error){box.innerHTML="<p>Timeline indisponible.</p>";return}
 renderPlayerSessions(box,data,{authorized,scope:owner+':'+key});
 renderAdminPlayerSummary(box,key);
 void mountSupportDossier(box,{client,owner,target:key.slice(2),authorized});
 void mountAdventureAccess(box,{client,owner,target:key.slice(2),authorized,packs:CONTENT_PACKS});
 void mountPlayInvitation(box,{client,owner,target:key.slice(2),authorized});
}
function adminAlerts(rows){
 const alerts=[];
 for(const r of rows||[]){const started=Number(r.started)||0,completed=Number(r.completed)||0;if(started<3)continue;const rate=started?completed/started:0;if(rate<.55)alerts.push("Q"+r.quest_ordinal+" : seulement "+Math.round(rate*100)+" % des joueurs observés terminent la quête ("+started+" joueurs).");if(Number(r.resets)>=started)alerts.push("Q"+r.quest_ordinal+" : resets élevés ("+r.resets+" pour "+started+" joueurs).");if(Number(r.hints)>started*.8)alerts.push("Q"+r.quest_ordinal+" : indices très utilisés ("+r.hints+").")}
 return alerts.slice(0,6);
}
function canonicalQuestAccess(quest,as={}){
 return canonicalInsertedQuestDecision(quest,navigationProgress(),{
  entitlements:adventureAccessEntitlements(),entitlementsState:adventureEntitlementsState(),attempt:attemptEngine.snapshot(),
  signedIn:qaActive||!!lumenUser,accountPending:accountPending(),cloudReady:qaActive||cloudProfileReady,confirmedReplay:confirmedReplayAllowed(quest),...offlineQuestAccessContext(),...as
 });
}
function canonicalQuestAvailable(quest){return canonicalQuestAccess(quest).status==='ready'}
function restoreCanonicalCampaignAttempt(){
 if(socialChallenge||qaActive)return;
 let saved;
 try{saved=JSON.parse(localStorage.getItem(attemptEngine.storageKey)||'null')}catch{return}
 const ownerId=localStorage.getItem('lumenCloudOwnerId');
 if(Number.isSafeInteger(saved?.questId)&&saved.startedAt&&['campaign','replay'].includes(saved.mode)&&['RUNNING','PAUSED'].includes(saved.state)){
  if(lumenUser&&lumenUser.id!==ownerId){preserveAttemptSnapshot(localStorage,attemptEngine.storageKey);return}
  const quest=canonicalQuestForLegacy(saved.questId-1);
  if(quest&&questIsAccessible(quest.legacyIndex)){levelIndex=quest.legacyIndex;replayMode=saved.mode==='replay'}
  return;
 }
 const quest=canonicalAttemptToResume(saved,canonicalQuestList(),{ownerId,progress:lumenProgress});
 if(!quest){
  if(saved?.attemptId&&typeof saved.questId==='string'&&Number.isNaN(Number(saved.questId))&&['campaign','replay'].includes(saved.mode)&&['READY','RUNNING','PAUSED'].includes(saved.state))preserveAttemptSnapshot(localStorage,attemptEngine.storageKey);
  return;
 }
 if(lumenUser&&lumenUser.id!==ownerId){preserveAttemptSnapshot(localStorage,attemptEngine.storageKey);return}
 canonicalActiveQuest=quest;canonicalResumeOwner=ownerId;replayMode=saved.mode==='replay';
}
function resumeHydratedCampaignSelection({ownershipChanged=false}={}){
 if(qaActive||!cloudProfileReady||!lumenUser||socialChallenge)return false;
 const attempt=attemptEngine.snapshot();
 if(!ownershipChanged&&(replayMode||attempt?.mode!=='campaign'||attempt.state!==ATTEMPT_STATES.READY||attempt.startedAt||
  !Array.isArray(attempt.board)||!attempt.board.every(row=>Array.isArray(row)&&row.every(cell=>cell===0))))return false;
 const next=nextCanonicalQuest(lumenProgress.solved,lumenProgress.canonicalQuestState,adventureAccessEntitlements(),lumenProgress);
 if(next.status!=='ready')return false;
 const nextId=next.quest.legacyIndex===null?next.quest.id:next.quest.legacyIndex+1;
 if(!ownershipChanged){
  if(attempt.questId===nextId)return false;
  // A dormant catch-up selection is not an active run. Archive it before
  // resuming the account's preserved frontier; never move a started/replay run.
  try{preserveAttemptSnapshot(localStorage,attemptEngine.storageKey)}catch{
   recordCloudDiagnostic('campaign_resume_deferred',{reason:'attempt_backup'});return false;
  }
 }
 attemptEngine.clear();
 canonicalActiveQuest=next.quest.legacyIndex===null?next.quest:null;
 canonicalResumeOwner=canonicalActiveQuest?lumenUser.id:null;
 levelIndex=next.quest.legacyIndex??Math.min(currentQuestPosition(),currentQuestLimit()-1);
 replayMode=false;
 loadPuzzle();refreshJourney();return true;
}
function resumeCanonicalCampaignBoundary(){
 if(qaActive||!cloudProfileReady||!lumenUser||socialChallenge||canonicalActiveQuest||replayMode||learningReplayActive())return false;
 const quest=nextCanonicalAtLegacyBoundary(canonicalQuestList(),lumenProgress,{
  atBoundary:!!lumenProgress.solved?.[levelIndex],afterOrdinal:canonicalQuestForLegacy(levelIndex)?.ordinal??0,
  attempt:attemptEngine.snapshot(),available:canonicalQuestAvailable
 });
 // Automatic resume, not a choice of the player: the warning waits for the first move (#1337).
 return quest?startCanonicalQuest(quest,{confirmedCooldown:true}):false;
}
function canonicalQuestLockReason(quest,decision=canonicalQuestAccess(quest)){
 if(decision.status==='entitlements-loading')return t('sky.accessLoadingCopy');
 if(decision.status==='entitlements-unavailable')return t('sky.accessErrorCopy');
 if(decision.status==='pack-locked')return t('map.notUnlocked');
 if(decision.status==='sync-required')return t('map.needSync');
 if(decision.status==='missing-content')return t('map.missingContent');
 if(decision.status==='catalogue-incompatible')return t('map.updateRequired');
 const prerequisite=canonicalQuestList().find(q=>q.id===decision.questId);
 return prerequisite?t('map.priorQuest',{number:prerequisite.ordinal}):t('map.priorQuests');
}
function startCanonicalQuest(quest,{confirmedCooldown=false,filtered=false}={}){
 if(!canonicalQuestAvailable(quest))return false;
 const replay=questIsCompleted(lumenProgress,quest.id);
 if(!confirmedCooldown&&questPauseRemaining(quest)){
  showReplayCooldown(quest,()=>startCanonicalQuest(quest,{confirmedCooldown:true,filtered}));return true;
 }
 leavePendingVictoryForNavigation();
 canonicalActiveQuest=quest;
 canonicalResumeOwner=lumenUser?.id??null;
 levelIndex=Math.max(0,Math.min(currentQuestPosition(),currentQuestLimit()-1));
 replayMode=replay;socialChallenge=null;
 if(['COMPLETED','ABANDONED'].includes(attemptEngine.snapshot()?.state))attemptEngine.clear();
 document.getElementById("mapModal").hidden=true;
 for(const id of ["undo","hint","autoCross"])document.getElementById(id).disabled=false;
 loadPuzzle(null,filtered);usedHintThisGame=false;refreshJourney();return true;
}

function renderCanonicalJourneyPreview(){
 const modal=document.getElementById("mapModal");if(!modal)return;
 let section=modal.querySelector("#canonicalJourneyPreview");
 if(!section){section=document.createElement("section");section.id="canonicalJourneyPreview";section.setAttribute("aria-label","Catalogue des Aventures");
  const sheet=modal.querySelector(".map-sheet");if(!sheet)return;sheet.appendChild(section)}
 section.replaceChildren();
 const title=document.createElement("h3");title.textContent="Toutes les Aventures";section.appendChild(title);
 const warning=document.createElement("p");warning.textContent="Les quêtes suivent leur ordre de progression. Les étapes déjà débloquées restent accessibles quand le catalogue s’agrandit. Les nouvelles grilles restent à réussir, avec un compte synchronisé.";
 section.appendChild(warning);
 for(const adventure of canonicalAdventureSummary(lumenProgress)){
  const group=document.createElement("details"),heading=document.createElement("summary");
  heading.textContent=adventure.title+" · "+adventure.completed+"/"+adventure.quests+" quêtes";group.appendChild(heading);
  const constellationIds=[...new Set(canonicalPackQuests(adventure.id).map(q=>q.constellationId))];
  for(const id of constellationIds){
   const quests=canonicalConstellationQuests(id),c=document.createElement("details"),label=document.createElement("summary");
   label.textContent=(CONTENT_CONSTELLATIONS.find(x=>x.id===id)?.label||id)+" · "+quests.length+" quêtes";c.appendChild(label);
   const list=document.createElement("div");list.className="canonical-quest-list";
   for(const quest of quests){
    const legacy=quest.legacyIndex,solved=legacy!==null?!!lumenProgress.solved?.[legacy]:!!lumenProgress.canonicalQuestState?.[quest.id]?.solved;
    const available=legacy===null?canonicalQuestAvailable(quest):questIsAccessible(legacy);
    const lockReason=legacy===null?canonicalQuestLockReason(quest):'termine d’abord les quêtes précédentes';
    const status=solved?(available?'terminée, rejouable':'terminée · '+lockReason):available?'disponible':lockReason;
    const button=document.createElement("button");button.type="button";button.className="puzzle-card"+(solved?" done":"")+(!available&&!solved?" locked":"");
    button.textContent="Quête "+quest.ordinal+" · "+quest.difficulty.label+(solved?" · terminée ✓":!available?" · "+lockReason:"");
    button.title='Quête '+quest.ordinal+' · '+status;
    button.setAttribute('aria-label',button.title);
    button.disabled=!available;button.dataset.questId=quest.id;
    if(available)button.onclick=()=>{if(solved){openQuestReview(quest);return}if(legacy===null){startCanonicalQuest(quest);return}canonicalActiveQuest=null;levelIndex=legacy;replayMode=false;modal.hidden=true;loadPuzzle();refreshJourney()};
    list.appendChild(button);
   }
   c.appendChild(list);group.appendChild(c);
  }
  section.appendChild(group);
 }
}
function renderAdminCatalogue(){
 const host=document.getElementById("adminCatalogueTree");
 if(!host)return;
 host.replaceChildren();
 for(const adventure of adminCanonicalCatalogueTree()){
  const group=document.createElement("details");
  const heading=document.createElement("summary");
  heading.textContent=adventure.name+" · "+adventure.constellations.length+" constellations · "+adventure.questCount+" quêtes";
  group.appendChild(heading);
  for(const constellation of adventure.constellations){
   const section=document.createElement("details");
   const label=document.createElement("summary");
   label.textContent=constellation.name+" · "+constellation.quests.length+" grilles";
   section.appendChild(label);
   const wrap=document.createElement("div");wrap.className="admin-table-wrap";
   const table=document.createElement("table");
   const thead=document.createElement("thead");
   const header=document.createElement("tr");
   for(const title of ["Quête","Grille","Taille","Difficulté"]){const th=document.createElement("th");th.textContent=title;header.appendChild(th)}
   thead.appendChild(header);table.appendChild(thead);
   const tbody=document.createElement("tbody");
   for(const quest of constellation.quests){
    const tr=document.createElement("tr");
    for(const value of [quest.number,quest.id||"—",quest.size?quest.size+"×"+quest.size:"—",quest.difficulty]){
     const td=document.createElement("td");td.textContent=String(value);tr.appendChild(td);
    }
    tbody.appendChild(tr);
   }
   table.appendChild(tbody);wrap.appendChild(table);section.appendChild(wrap);group.appendChild(section);
  }
  host.appendChild(group);
 }
}
async function loadAdminCockpit(){
 if(!lumenUser||!lumenSupabase||!hasInternalCapability('analytics_cockpit'))return;
 const requestUser=lumenUser.id,requestClient=lumenSupabase,request={};
 const modal=document.getElementById('adminCockpit');if(modal)modal.cockpitOwner=requestUser;
 loadAdminCockpit.request=request;
 const authorized=()=>lumenUser?.id===requestUser&&lumenSupabase===requestClient&&hasInternalCapability('analytics_cockpit')&&loadAdminCockpit.request===request;
 let supportLookup=document.getElementById('adminSupportLookup');
 if(!supportLookup){supportLookup=document.createElement('div');supportLookup.id='adminSupportLookup';document.getElementById('adminPlayers').after(supportLookup)}
 mountSupportLookup(supportLookup,{client:requestClient,owner:requestUser,authorized});
 const status=document.getElementById("adminCockpitStatus"),days=Number(document.getElementById("adminCockpitDays")?.value||7);
 status.textContent="Actualisation…";
 const [cockpit,accounts,playerSnapshot,syncHealth,questMetrics,engagement,versionHealth,criticalIncidents,healthSnapshot]=await Promise.all([
   lumenSupabase.rpc("lumen_admin_cockpit",{p_days:days}),
   lumenSupabase.rpc("lumen_admin_accounts",{p_limit:250}),
   lumenSupabase.rpc("lumen_admin_recent_players",{p_limit:250}),
   lumenSupabase.rpc("lumen_admin_sync_health",{p_days:days}),
   lumenSupabase.rpc("lumen_admin_quest_metrics",{p_days:days}),
   lumenSupabase.rpc("lumen_admin_engagement",{p_days:days}),
   lumenSupabase.rpc("lumen_admin_version_health",{p_days:days}),
   lumenSupabase.rpc("lumen_admin_critical_incidents"),
   lumenSupabase.rpc("lumen_admin_health_snapshot",{p_days:days})
 ].map(request=>Promise.resolve(request).catch(()=>({error:{message:'Service indisponible'}}))));
 if(!authorized())return;
 // #708 Lot C: Acquisition & engagement (aggregates; a failed source is shown as unavailable).
 renderAnalyticsEngagement(document.getElementById('analyticsEngagement'),engagement.error?null:engagement.data,{collectionEnabled:cockpit.data?.collection?.enabled===true,t});
 // #708 Lot D: release comparison with exposure (a failed source is unavailable, not 0).
 renderVersionHealth(document.getElementById('analyticsVersions'),versionHealth.error?null:versionHealth.data,{t});
 renderHealthCockpit(document.getElementById('analyticsHealthCockpit'),healthSnapshot.error?null:healthSnapshot.data,{t});
 renderCriticalIncidents(document.getElementById('analyticsCriticalIncidents'),criticalIncidents.error?null:criticalIncidents.data,{
  t,acknowledge:async (signature,episode)=>{
   if(!authorized())return false;
   const result=await requestClient.rpc('lumen_admin_ack_critical_incident',{p_signature:signature,p_episode:episode});
   return authorized()&&!result.error&&result.data===true;
  }
 });
 const receivedPlayers=new Map((cockpit.data?.service_activity?.players||[]).map(p=>[p.player_key,p]));
 const players=analyticsPlayers(playerSnapshot.error?[]:playerSnapshot.data,accounts.error?[]:accounts.data).map(x=>({...x,current_quest:Math.max(questMetrics.data?.current_players?.[x.player_key]||0,receivedPlayers.get(x.player_key)?.furthest_confirmed_quest||0)||null}));
 const playerError=playerSnapshot.error&&accounts.error;
 // #708: one bounded read gives the facts of the whole player table (replaces observations).
 let observations;try{observations=await requestClient.rpc('lumen_admin_player_health',{p_player_keys:players.map(p=>p.player_key)})}catch(_){observations={error:true}}
 if(!authorized())return;
 adminHealth=observations.error?null:observations.data;adminPlayerNames=new Map(players.map(p=>[p.player_key,String(p.display_name||p.player_label||'Joueur')]));
 const d={...cockpit.data,friction:questMetrics.data?.friction||[],funnel:questMetrics.data?.funnel||[]},m=d.summary||{};
 document.getElementById("adminCockpitKpis").innerHTML=[
  ["Joueurs uniques",null],["Nouveaux",null],["Revenants",null],["DAU",null],["WAU",null],["Sessions",null],["Quêtes commencées",null],["Quêtes terminées",null],["Feedbacks reçus",m.feedback_count]
 ].map(x=>'<div class="admin-kpi"><strong>'+(x[1]==null?'—':adminNumber(x[1]))+'</strong><span>'+x[0]+'</span></div>').join("");
 const health=syncHealth.error?null:syncHealth.data;
 const incidentView=document.getElementById('adminDiagnosticIncidents');
 renderIncidentInvestigation(incidentView,health?.diagnostics,{authorized});
 const daily=d.daily||[],max=Math.max(1,...daily.map(x=>Number(x.players)||0));
 document.getElementById("adminDailyChart").innerHTML=daily.map(x=>'<div class="admin-bar" style="height:'+Math.max(4,Math.round(100*(Number(x.players)||0)/max))+'%" data-label="'+adminEsc(x.activity_date+" · "+x.players+" joueurs")+'"></div>').join("");
 document.getElementById("adminRetention").innerHTML=["j1","j3","j7"].map(k=>'<div><strong>—</strong><span>'+k.toUpperCase()+' · collecte interrompue</span></div>').join("");
 const funnel=d.funnel||[];document.getElementById("adminFunnel").innerHTML=funnel.map(x=>'<div class="admin-funnel-row"><span>'+adminEsc(x.label)+'</span><strong>'+(x.players==null?'—':adminNumber(x.players))+' joueur(s) observé(s)</strong></div>').join("");
 document.getElementById("adminFriction").innerHTML=(d.friction||[]).map(x=>'<tr><td>Q'+x.quest_ordinal+'</td>'+[x.started,x.completed,x.resets,x.abandons,x.hints,x.verifies].map(value=>'<td>'+(value==null?'—':adminNumber(value))+'</td>').join('')+'<td>'+(x.median_seconds==null?'—':Math.round(x.median_seconds)+' s')+'</td></tr>').join('');
 const syncAlerts=health&&Number(health.stalled_players)>0?["Hydratation : "+health.stalled_players+" compte(s) avec un incident non résolu connu depuis plus de 15 minutes ; état actuel à vérifier"]:[];
 const outboxAlerts=health?.outbox?.alerts||[];
 const detailAlerts=incidentAlerts(buildIncidentInvestigation(health?.diagnostics));
 const alerts=[...syncAlerts,...outboxAlerts.map(a=>'Sauvegarde '+a.state+' · '+a.pending+' opération(s) · '+a.platform+' · '+a.version),...detailAlerts.map(a=>a.text)];document.getElementById("adminAlerts").innerHTML=alerts.map(x=>'<div class="admin-alert"><strong>⚠</strong><span>'+adminEsc(x)+'</span></div>').join("")||"<p>Pas d’alerte dans les sources disponibles. La couverture reste partielle.</p>";
 const directory=document.getElementById('adminPlayers');
 if(playerError){directory.replaceChildren();const note=document.createElement('p');note.textContent='Activité récente indisponible.';directory.append(note)}
 else renderPlayerDirectory(directory,players,observations.error?undefined:observations.data,{authorized,onSelect:loadAdminTimeline,onReports:showPlayerReports,t});
 const timeline=document.getElementById('adminTimeline');
 if(timeline?.cockpitPlayer){
  if(players.some(p=>p.player_key===timeline.cockpitPlayer))loadAdminTimeline(timeline.cockpitPlayer);
  else {timeline.cockpitRequest=null;timeline.cockpitPlayer=null;timeline.textContent='Sélectionne un joueur inscrit.'}
 }
 const accountRows=document.getElementById("adminAccounts");
 if(accountRows)accountRows.innerHTML=accounts.error?'<tr><td colspan="6">Comptes indisponibles.</td></tr>':(accounts.data||[]).map(x=>'<tr><td>'+adminEsc(x.email||"—")+'</td><td>'+adminEsc(x.nickname||"—")+'</td><td>'+new Date(x.created_at).toLocaleString("fr-FR")+'</td><td>'+(x.last_sign_in_at?new Date(x.last_sign_in_at).toLocaleString("fr-FR"):"—")+'</td><td>'+(x.last_activity?new Date(x.last_activity).toLocaleString("fr-FR"):"—")+'</td><td>'+(questMetrics.data?.current_players?.['u:'+x.user_id]||"—")+'</td></tr>').join("")||'<tr><td colspan="6">Aucun compte.</td></tr>';
 // #1020: the inbox reads its own page (filters and counters kept across refreshes).
 void adminFeedbackInbox(requestUser,requestClient).load();
 renderAnalyticsDashboard({overview:document.getElementById('analyticsOverview'),journeys:document.getElementById('analyticsJourneys'),technical:document.getElementById('analyticsTechnical')},
  buildAnalyticsDashboard({product:cockpit.error?null:cockpit.data,quests:questMetrics.error?null:questMetrics.data,health,players,observations:observations.error?null:observations.data,catalogue:adminCanonicalCatalogueTree(),days}),
  {authorized,scope:requestUser,onAction:action=>{
   if(!authorized())return;
   const reveal=host=>{let parent=host.parentElement;while(parent&&parent!==modal){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement}host.closest('details')?.querySelector('summary')?.focus();host.scrollIntoView({block:'nearest'})};
   const section=action.type==='quest'?'journeys':['player','players'].includes(action.type)?'players':action.type==='diagnostics'?'sync':action.section;
   adminAnalytics?.navigate(section);
   if(action.type==='quest')revealAnalyticsQuest(document.getElementById('analyticsJourneys'),action.key);
   if(['player','players'].includes(action.type)){
    const directory=document.getElementById('adminPlayers'),search=directory.querySelector('input[type=search]');
    if(search){search.value='';search.dispatchEvent(new Event('input'))}
    directory.querySelector('[data-health-filter="'+(action.state||'all')+'"]')?.click();
    if(action.type==='player')void loadAdminTimeline(action.key);
    reveal(document.getElementById(action.type==='player'?'adminTimeline':'adminPlayers'));
   }
   if(action.type==='diagnostics'){
    const host=document.getElementById('adminDiagnosticIncidents');
    const filter=host.querySelector('[aria-label="Filtrer les épisodes contenant une version de LUMEN"]');
    if(filter&&[...filter.options].some(option=>option.value===action.version)){filter.value=action.version;filter.dispatchEvent(new Event('change'))}
    reveal(host);
   }
  }});
 const missing=[[cockpit.error,'activité agrégée'],[questMetrics.error,'parcours'],[syncHealth.error,'santé technique'],[playerSnapshot.error,'activité analytique des joueurs'],[accounts.error,'métadonnées des comptes'],[observations.error,'états individuels']].filter(x=>x[0]).map(x=>x[1]);
 status.textContent='Actualisé à '+new Date().toLocaleTimeString('fr-FR')+(missing.length?' · Indisponible : '+missing.join(', '):' · Chaque indicateur précise son périmètre.');
}
// #1078 Écrans consultés: one aggregate read, only when Acquisition & engagement is
// shown or its own filter changes (cached per request until « Actualiser »).
let screenAdoptionInternal=false;const screenAdoptionCache=new Map();
async function loadScreenAdoption({force=false}={}){
 const host=document.getElementById('analyticsScreens');
 if(!host||!lumenUser||!lumenSupabase||!hasInternalCapability('analytics_cockpit'))return;
 if(force)screenAdoptionCache.clear();
 const requestUser=lumenUser.id,client=lumenSupabase,request={};loadScreenAdoption.request=request;
 const authorized=()=>lumenUser?.id===requestUser&&lumenSupabase===client&&hasInternalCapability('analytics_cockpit')&&loadScreenAdoption.request===request;
 const args={p_days:screenAdoptionDays(document.getElementById('adminCockpitDays')?.value),p_include_internal:screenAdoptionInternal},key=JSON.stringify([requestUser,args]);
 const view={includeInternal:screenAdoptionInternal,onInternal:value=>{screenAdoptionInternal=!!value;void loadScreenAdoption()},t,locale:localePreference?.locale??'fr'};
 if(!screenAdoptionCache.has(key)){
  renderScreenAdoption(host,{...view,loading:true});
  const result=await Promise.resolve(client.rpc('lumen_admin_screen_adoption',args)).catch(()=>({error:true}));
  if(!authorized())return;
  if(result.error||!result.data){renderScreenAdoption(host,{...view,failed:true});return}
  screenAdoptionCache.set(key,result.data);
 }
 renderScreenAdoption(host,{...view,data:screenAdoptionCache.get(key)});
}
// #1036 Notifications et rétention: one aggregate read, only when Acquisition &
// engagement is shown or its own filter changes (cached until « Actualiser »).
let pushRetentionInternal=false;const pushRetentionCache=new Map();
async function loadPushRetention({force=false}={}){
 const host=document.getElementById('analyticsPush');
 if(!host||!lumenUser||!lumenSupabase||!hasInternalCapability('analytics_cockpit'))return;
 if(force)pushRetentionCache.clear();
 const requestUser=lumenUser.id,client=lumenSupabase,request={};loadPushRetention.request=request;
 const authorized=()=>lumenUser?.id===requestUser&&lumenSupabase===client&&hasInternalCapability('analytics_cockpit')&&loadPushRetention.request===request;
 const args={p_include_internal:pushRetentionInternal},key=JSON.stringify([requestUser,args]);
 const view={includeInternal:pushRetentionInternal,onInternal:value=>{pushRetentionInternal=!!value;void loadPushRetention()},t,locale:localePreference?.locale??'fr'};
 if(!pushRetentionCache.has(key)){
  renderPushRetention(host,{...view,loading:true});
  const result=await Promise.resolve(client.rpc('lumen_admin_push_retention',args)).catch(()=>({error:true}));
  if(!authorized())return;
  if(result.error||!result.data){renderPushRetention(host,{...view,failed:true});return}
  pushRetentionCache.set(key,result.data);
 }
 renderPushRetention(host,{...view,data:pushRetentionCache.get(key)});
}
// #1044 Activité & Premium: three aggregate reads in one group, only when the section
// is shown or a filter changes (cached per filter set until « Actualiser »).
let activityFilters={...ACTIVITY_DEFAULTS},activityLoaded=null;
// #1164: the per-player table is a fourth aggregate read of the same group; its own
// view, filter and page changes read that one aggregate again (cached per request
// until « Actualiser »), never on a timer.
let quotaPlayersView={...QUOTA_PLAYERS_DEFAULTS};const quotaPlayersCache=new Map();
async function loadActivityCockpit({force=false}={}){
 const host=document.getElementById('analyticsActivity');
 if(!host||!lumenUser||!lumenSupabase||!hasInternalCapability('analytics_cockpit'))return;
 const filters={...activityFilters},key=JSON.stringify(filters);
 if(!force&&activityLoaded===key)return;
 activityLoaded=key;
 if(force)quotaPlayersCache.clear();
 const requestUser=lumenUser.id,client=lumenSupabase,request={};loadActivityCockpit.request=request;
 const authorized=()=>lumenUser?.id===requestUser&&lumenSupabase===client&&hasInternalCapability('analytics_cockpit')&&loadActivityCockpit.request===request;
 const onFilter=next=>{activityFilters=next;quotaPlayersView={...quotaPlayersView,offset:0};void loadActivityCockpit()};
 const readQuotaPlayers=async state=>{
  const args=quotaPlayersArgs(filters,state),cacheKey=JSON.stringify(args);
  if(!quotaPlayersCache.has(cacheKey)){
   const result=await Promise.resolve(client.rpc('lumen_admin_quota_players',args)).catch(()=>({error:true}));
   if(result.error||!result.data)return null;
   if(authorized())quotaPlayersCache.set(cacheKey,result.data);
  }
  return quotaPlayersCache.get(cacheKey)??null;
 };
 const onQuotaPlayers=async next=>{
  if(!authorized())return;
  const state=quotaPlayersState(next),target=host.querySelector('[data-quota-players]');quotaPlayersView=state;
  const common={state,filters,onChange:onQuotaPlayers,...view};
  renderQuotaPlayers(target,{...common,loading:true});
  const data=await readQuotaPlayers(state);
  if(!authorized()||quotaPlayersView!==state)return;
  renderQuotaPlayers(host.querySelector('[data-quota-players]'),{...common,data,failed:!data});
 };
 const view={t,locale:localePreference?.locale??'fr'};
 renderActivityCockpit(host,{filters,status:t('admin.activity.loading'),onFilter,...view});
 const quests=canonicalQuestList(),threshold=Number(commerce.state.config.thresholdConstellation)||4;
 const discovery=discoveryQuestIds(quests,threshold);
 const safe=promise=>Promise.resolve(promise).catch(()=>({error:true}));
 const playersState=quotaPlayersState(quotaPlayersView);
 const [activity,conversion,simulation,players]=await Promise.all([
  safe(client.rpc('lumen_admin_activity',{p_days:filters.days,p_include_internal:filters.includeInternal,p_segment:filters.segment,p_discovery_quests:discovery.length?discovery:null})),
  safe(client.rpc('lumen_admin_conversion',{p_days:filters.days,p_include_internal:filters.includeInternal,p_channel:filters.channel,p_window_days:filters.windowDays})),
  discovery.length?safe(client.rpc('lumen_admin_quota_simulation',{p_days:filters.days,p_discovery_quests:discovery,p_quotas:SIMULATED_QUOTAS,p_replay_quota:Number(commerce.state.config.replayDaily)||5})):{error:true},
  readQuotaPlayers(playersState)]);
 if(!authorized())return;
 if(activity.error)activityLoaded=null;
 renderActivityCockpit(host,{activity:activity.error?null:activity.data,conversion:conversion.error?null:conversion.data,simulation:simulation.error?null:simulation.data,filters,onFilter,
  quotaPlayers:{data:players,failed:!players,state:playersState,onChange:onQuotaPlayers},
  ...view,status:(()=>{const missing=[[activity.error,'admin.activity.srcActivity'],[conversion.error,'admin.activity.srcConversion'],[simulation.error,'admin.activity.srcSimulation']].filter(x=>x[0]).map(x=>t(x[1])).join(', ');
   return t('admin.activity.refreshed',{time:new Date().toLocaleTimeString(view.locale==='en'?'en-GB':view.locale)})+(missing?t('admin.activity.unavailableList',{list:missing}):'')})()});
}
function setupAdminCockpit(){
 const open=document.getElementById("adminCockpitOpen"),modal=document.getElementById("adminCockpit"),close=document.getElementById("adminCockpitClose"),refresh=document.getElementById("adminCockpitRefresh"),days=document.getElementById("adminCockpitDays");
 if(!open||!modal)return;
 adminAnalytics=createAnalyticsNavigation({window,document,modal,
  allowed:()=>!!lumenUser&&!!lumenSupabase&&hasInternalCapability('analytics_cockpit'),
  onOpen:()=>{pauseGameClock();updateAttemptUI();renderAdminCatalogue();loadAdminCockpit()},
  onPeriodChange:loadAdminCockpit,
  onSection:section=>{if(section==='activity')void loadActivityCockpit();if(section==='acquisition'){void loadScreenAdoption();void loadPushRetention()}}
 });
 open.textContent='📊 Ouvrir Analytics';open.onclick=()=>adminAnalytics.open();
 close.onclick=()=>adminAnalytics.close();refresh.onclick=()=>{loadAdminCockpit();if(adminAnalytics.section()==='activity')void loadActivityCockpit({force:true});else activityLoaded=null;if(adminAnalytics.section()==='acquisition'){void loadScreenAdoption({force:true});void loadPushRetention({force:true})}else{screenAdoptionCache.clear();pushRetentionCache.clear()}};
 days.onchange=()=>{loadAdminCockpit();if(adminAnalytics.section()==='acquisition')void loadScreenAdoption()};
 modal.onclick=e=>{if(e.target===modal)adminAnalytics.close()};
 adminAnalytics.syncAccess();
 const preview=document.getElementById('adminPreviewMastery');
 if(preview)preview.onclick=()=>{
  if(!hasInternalCapability('analytics_cockpit'))return;
  const status=document.getElementById('adminPreviewStatus');
  if(previewAdventureMastery()){adminAnalytics.close();if(status)status.textContent=''}
  else if(status)status.textContent='Aperçu indisponible : ouvre d’abord une quête d’aventure, hors célébration en cours.';
 };
 const chapter=document.getElementById('adminPreviewChapter');
 if(chapter)chapter.onclick=()=>{
  if(!hasInternalCapability('analytics_cockpit'))return;
  const status=document.getElementById('adminPreviewStatus');
  if(previewChapterTransition()){adminAnalytics.close();if(status)status.textContent=''}
  else if(status)status.textContent=t('admin.previewChapterUnavailable');
 };
}
setupAdminCockpit();

function setupBetaFeedback(){
 // #960: compact report form (bug, question, suggestion) with a receipt, a kept
 // draft and idempotent retries. The board is untouched: the modal pauses the clock.
 const feedbackPlatform=()=>{const p=diagnosticContext().platform;return p==='android-web'&&document.referrer.startsWith('android-app://')?'android-twa':p};
 const feedbackContext=({surface,errorCode}={})=>{
   const q=activeQuest(),pack=q?CONTENT_PACKS.find(item=>item.id===q.packId):null;
   return buildFeedbackContext({appVersion:LUMEN_APP_VERSION,locale:document.documentElement.lang,platform:feedbackPlatform(),
    userAgent:navigator.userAgent,screen:innerWidth+'x'+innerHeight,standalone:lumenIsStandalone(),online:navigator.onLine,
    quest:q?{id:q.id,ordinal:q.ordinal,puzzleId:q.legacyIndex===null?undefined:q.legacyIndex+1,inProgress:!!state&&!celebrated}:null,
    adventure:pack?adventureDisplayName(pack,t):null,surface,errorCode,sessionId:feedbackSessionId(sessionStorage),androidVersion:LUMEN_NATIVE_VERSION});
 };
 // #1010: the report carries the sync journal (v3); an older server keeps v2.
 const sendFeedback=async({kind,message,context,clientRef,journal,snapshot=null,support=null})=>{
  if(!lumenSupabase)throw Error('offline');
  // #960: v4 also keeps the snapshot of the moment and the support references (bugs).
  let {data,error,status}=await lumenSupabase.rpc("lumen_send_feedback_v4",{p_anonymous_id:lumenAnonymousId,p_kind:kind,p_message:message,p_context:context,p_client_ref:clientRef,p_journal:journal?.length?journal:null,
   p_snapshot:snapshot||null,p_support_case_id:support?.caseId||null,p_support_capture_id:support?.captureId||null});
  if(error?.code==='PGRST202'&&status===404)({data,error,status}=await lumenSupabase.rpc("lumen_send_feedback_v3",{p_anonymous_id:lumenAnonymousId,p_kind:kind,p_message:message,p_context:context,p_client_ref:clientRef,p_journal:journal?.length?journal:null}));
  if(error?.code==='PGRST202'&&status===404)({data,error}=await lumenSupabase.rpc("lumen_send_feedback_v2",{p_anonymous_id:lumenAnonymousId,p_kind:kind,p_message:message,p_context:context,p_client_ref:clientRef}));
  if(error){console.warn("LUMEN feedback",error);throw Error(error.message||'failed')}
  return data;
 };
 // Players who share technical diagnostics send one report by themselves when
 // the game is visibly stuck (hydration failure, repeated pending victories or
 // saves); at most one per device every 6 hours. Never for guests or QA.
 autoIncidentReporter=createAutoIncidentReporter({storage:localStorage,
  enabled:()=>!!lumenUser&&!!lumenSupabase&&!qaActive&&diagnosticEnabled&&diagnosticOwner===lumenUser?.id,
  send:({code,count,journal})=>sendFeedback({kind:'bug',message:'[auto] '+code+' x'+count,context:feedbackContext({surface:'auto',errorCode:code}),clientRef:newClientRef(),journal})});
 // #960: the state at the moment of the report, from memory and local storage only.
 const openSurface=()=>['rulesModal','socialHub','friendsModal','myChallengesModal','circlesModal','dailyInfoPopover','mobileAuthPopover','lumenShareDialog','myReportsModal']
  .find(id=>{const node=document.getElementById(id);return node&&!node.hidden})||null;
 const reportSnapshot=({surface}={})=>{
  let outbox=null;
  try{const summary=typeof lastOutboxDiagnosticFingerprint==='string'?JSON.parse(lastOutboxDiagnosticFingerprint):null;
   if(summary&&lastOutboxDiagnosticOwner===lumenUser?.id)outbox={state:lastOutboxObservation?.state,canonical:summary.canonical?.pending,legacy:summary.legacy?.pending,wallet:summary.wallet?.pending}}catch{}
  const q=activeQuest(),pack=q?CONTENT_PACKS.find(item=>item.id===q.packId):null,attempt=attemptEngine.snapshot(),device=outboxDeviceHealth();
  return buildReportSnapshot({surface,menu:openSurface(),online:navigator.onLine,
   hydration:{state:!lumenUser?'guest':cloudProfileReady?'ready':cloudProfileFailure?'failed':'pending',error:cloudProfileFailure?.reason},
   outbox,journal:buildFeedbackJournal(localStorage),
   storage:{ratio:Number.isFinite(device.bytes)?Math.round(device.bytes/LOCAL_STORAGE_LIMIT_BYTES*100):null,error:device.error},
   quest:q?{id:q.id,adventure:pack?.id,ordinal:q.ordinal}:null,attempt:q&&attempt?attempt:null,
   board:q&&Array.isArray(state)?state.map((row,r)=>row.map((_,c)=>displayedCellState(r,c))):null});
 };
 betaFeedback=createBetaFeedback({document,storage:localStorage,t,
  context:feedbackContext,
  journal:()=>buildFeedbackJournal(localStorage),
  snapshot:reportSnapshot,
  guest:()=>!lumenUser,
  // #959: the complete account copy is never pre-ticked; it can be previewed here.
  fullCopy:{available:()=>!!lumenUser&&!!lumenSupabase&&!qaActive&&!!supportSession,
   prepare:()=>supportQuickSend.prepare(),
   send:copy=>supportQuickSend.send(copy),
   preview:()=>lumenUser?captureSupportCopy({storage:localStorage,owner:lumenUser.id,code:'manual',version:appVersion()}):null},
  send:sendFeedback,
  onSent:(receipt,{background}={})=>{
   trackLumenEvent("feedback_submitted",activeQuest().legacyIndex===null?null:activeQuest().legacyIndex+1,analyticsContext());
   myReports?.noteSent();
   if(background)showRewardToast(t('feedback.sentLater',{id:String(receipt?.id??'—')}));
  }
 });
 // #1020: « Mes signalements » (own reports, answers, one complementary reply).
 myReports=createMyReports({document,storage:localStorage,t,
  rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({error:{offline:true}}),
  identity:()=>({userId:qaActive?null:lumenUser?.id||null,anonymousId:lumenAnonymousId,client:qaActive?null:lumenSupabase}),
  // #1415: a new summary updates the bell from what is known, without another read.
  onSummary:()=>{try{socialNotifications.recompute()}catch{}}});
 groupRanking=createGroupRanking({document,t,pageOwner:()=>rankingContext().owner,pageReader:(id,scope)=>(offset,limit)=>readCompetitionPage({p_kind:'adventure',p_id:id,p_scope:scope,p_offset:offset,p_limit:limit}),onClose:(kind,id)=>{if(v2Shell.active()){v2Sky?.render();v2Sky?.root.querySelector(kind==='constellation'?'.v2-constellation-ranking':kind==='chapter'?`.v2-chapter-row[data-chapter="${CSS.escape(String(id))}"] .v2-chapter-ranking`:'.v2-adventure-ranking')?.focus({preventScroll:true})}},signedIn:()=>!!rankingContext().owner&&!qaActive,nickname:()=>lumenNickname||'',locale:()=>localePreference?.locale??'fr',
  rpc:(name,args)=>{const c=rankingContext().client;return c?c.rpc(name,args):Promise.resolve({error:{offline:true}})}});

 // #1030 lot 2: advanced statistics (Premium, or offered once the feature is met).
 premiumStats=createPremiumStats({document,t,owner:()=>lumenUser?.id,rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({error:new Error('cloud_unavailable')}),
  questById:id=>canonicalQuestById(id),questName:q=>q?t('premiumStats.questLabel',{number:q.ordinal}):'',difficultyLabel:label=>localizedDifficultyName(label),formatDuration,locale:()=>localePreference?.locale??'fr'});
 const statsButton=document.getElementById('premiumStatsBtn');
 if(statsButton)statsButton.onclick=()=>premiumStatsOpen(statsButton);
 const reportsButton=document.getElementById('myReportsBtn');
 if(reportsButton)reportsButton.onclick=()=>myReports.open({origin:document.getElementById('mobileAccount')});
 // One summary per session (count only), so a new answer shows as a discreet dot.
 setTimeout(()=>{void myReports.check()},8000);
 document.getElementById("betaFeedbackBtn").onclick=e=>openBetaFeedback({surface:'menu',origin:document.getElementById('mobileAccount')});
 const fromHelp=document.getElementById("helpReportProblem");
 if(fromHelp)fromHelp.onclick=()=>{document.getElementById("rulesModal").hidden=true;openBetaFeedback({kind:'bug',surface:'help',origin:document.getElementById('mobileAccount')})};
 document.querySelectorAll(".difficulty-choices button").forEach(b=>b.onclick=()=>{
  // Rating is the final action on the completion card: advance immediately.
  const rating=b.dataset.rating,puzzleId=levelIndex+1;
  advanceToNextPuzzle();
  if(!lumenSupabase)return;
  lumenSupabase.rpc("lumen_rate_difficulty",{p_anonymous_id:lumenAnonymousId,p_puzzle_id:puzzleId,p_rating:rating})
   .then(({error})=>{if(error)console.warn("LUMEN difficulty rating",error)})
   .catch(e=>console.warn("LUMEN difficulty rating",e));
 });
}
function shouldAskDifficulty(i,questPassed){
 if(questPassed)return false;
 const card=i+1;
 return card===3||card===10||card===20||(card>20&&card%10===0);
}
function configureSuccessFeedback(questPassed){
 const box=document.getElementById("difficultyBox"),ask=false;
 if(box)box.hidden=!ask;
}

function endgameSeenKey(){return "lumenEndgameSeen:"+canonicalQuestList().length}
function endgameStats(){
 const quests=realSkyQuestList(),summary=canonicalScopeProgress(lumenProgress,{},quests);
 return {quests:summary.total,constellations:new Set(quests.map(q=>q.constellationId)).size,stars:summary.completed,...summary.badges};
}
function showEndgameCelebration(){
 if(!canonicalCampaignComplete(lumenProgress))return;
 const overlay=document.getElementById("endgameOverlay");if(!overlay)return;
 const stats=endgameStats();
 document.getElementById("endgameSummary").textContent=t('endgame.summary',{quests:stats.quests,constellations:stats.constellations,stars:stats.stars});
 document.getElementById("endgameAutonomy").textContent=stats.autonomy;
 document.getElementById("endgameNoError").textContent=stats.noError;
 document.getElementById("endgameMastery").textContent=stats.mastery;
 try{localStorage.setItem(endgameSeenKey(),"1")}catch(_){}
 overlay.hidden=false;
 trackLumenEvent("campaign_completed",null,{content_quests:stats.quests,constellations:stats.constellations,stars:stats.stars,autonomy_badges:stats.autonomy,no_error_badges:stats.noError,mastery_badges:stats.mastery});
 for(let i=0;i<36;i++){const spark=document.createElement("span");spark.className="endgame-spark";spark.textContent=i%4?"✦":"★";spark.style.left=(5+(i*37)%90)+"vw";spark.style.top=(8+(i*29)%82)+"vh";spark.style.animationDelay=((i%9)*.07)+"s";document.body.appendChild(spark);setTimeout(()=>spark.remove(),3600)}
}
function closeEndgameToSky(focus=true){
 const overlay=document.getElementById("endgameOverlay");if(overlay)overlay.hidden=true;
 openJourneyMap(focus);
}

function hideSuccess(){
 clearWinStar();
 rankingView.clear();
 const record=document.getElementById('successRecord');if(record){record.hidden=true;record.textContent='';record.classList.remove('personal-record-new')}
 let o=document.getElementById("successOverlay");
 if(o)o.classList.remove("show");
 board.classList.remove("win");
 document.querySelectorAll(".confetti").forEach(x=>x.remove());
 if(celebrated){document.getElementById("undo").disabled=true;document.getElementById("hint").disabled=true;document.getElementById("autoCross").disabled=true}
}
function setLearningReplaySuccessMode(active){
 for(const id of ["successRetry","successShare","successSky","successAchievement","successRewards"]){const el=document.getElementById(id);if(el)el.hidden=active}
 if(active){const difficulty=document.getElementById("difficultyBox"),result=document.getElementById("questResult");if(difficulty)difficulty.hidden=true;if(result)result.hidden=true}
}
function celebrateLearningReplaySuccess(){
 celebrated=true;attemptEngine.complete();clearInterval(timer);board.classList.add("win");
 document.getElementById("successTitle").textContent=t(levelIndex===0?'success.learningFirstTitle':'success.learningDoneTitle');
 document.getElementById("successSub").textContent=t(levelIndex===0?'success.learningFirstCopy':'success.learningDoneCopy');
 document.getElementById("successTime").textContent=document.getElementById("time").textContent;
 document.getElementById("successNew").textContent=t(levelIndex===0?'success.learningContinue':'success.learningBack');
 setLearningReplaySuccessMode(true);document.getElementById("successOverlay").classList.add("show");
}

let lastRewardState=null;
function renderSuccessRewards(stars,savedPerformance,priorBadges={},cooldownMs=0){
 const el=document.getElementById("successRewards");if(!el)return;
 const earned=savedPerformance.badges||{},qualifying=savedPerformance.qualifying,rewards=[];
 // #1318: keep the run the rules evaluated, to explain this attempt and no other.
 lastRewardState={stars,badges:{...earned},qualifying:!!qualifying,prior:{...priorBadges},completed:true,run:savedPerformance.run?{...savedPerformance.run}:null,cooldownMs};
 if(stars>0)rewards.push({cls:"star",icon:"★",label:t('results.starsEarned',{count:stars})});
 for(const [key,cls] of [["autonomy","autonomy"],["speed","speed"],["noError","no-error"],["mastery","mastery"]]){
  if(!earned[key])continue;
  const previous=!!priorBadges[key],newAward=qualifying&&!previous;
  if(!previous&&!newAward)continue;
  rewards.push({cls,icon:performanceIcon(key),label:t('results.'+key)+(previous?t('results.statusOwned'):''),previous});
 }
 el.innerHTML=rewards.map((r,i)=>'<span class="success-reward '+r.cls+(r.previous?' previously-earned':'')+'" style="--reward-delay:'+(220+i*210)+'ms"><span>'+r.icon+'</span><span>'+r.label+'</span></span>').join("");
 el.classList.toggle("mastery-earned",!!qualifying&&!!earned.mastery&&!priorBadges.mastery);
}
// Canonical achievements use the stable-ID server ledger, never the historical
// puzzle_id RPC or the old `solved[levelIndex]` reward calculation.
const walletOutbox=createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Wallet',onIssue:issue=>recordCloudDiagnostic('wallet_outbox_storage',{reason:issue.kind})});
async function claimWalletDaily(date,index){
 const ownerId=lumenUser?.id,client=lumenSupabase;
 const same=()=>lumenUser?.id===ownerId&&lumenSupabase===client&&!authSessionPending;
 if(!ownerId||!client)return null;
 try{
  if(!(await walletCommandsSupported(client))){if(lumenProgress.walletRevision)throw Error('Wallet server unavailable');return undefined}
  if(!same()||!cloudProfileReady||legacyCommandInFlight)return null;
  const day=await client.rpc('lumen_get_server_day');if(day.error||!same()||typeof day.data!=='string')return null;
  const operationId='daily-'+day.data+'-'+(index+1),request={kind:'daily',day:day.data,puzzleId:index+1};
  const prior=(await walletOutbox.pending(ownerId)).find(e=>e.operationId===operationId);
  if(!prior&&!(await flushCloudProfile()))return null;
  if(!same())return null;
  const before=structuredClone(lumenProgress);
  const result=await submitWalletCommand(walletOutbox,client,ownerId,operationId,prior?.reward.request||request,{
   sessionValid:same,beforeAcknowledge:saved=>{
    if(!same()||!sameCloudProfile(before,lumenProgress))throw Error('Daily context changed');
    lumenProgress=saved.profile;cloudProfileBaseline=cloneConfirmedProfile(saved.profile);
    const ready=cloudProfileReady;cloudProfileReady=false;try{saveLumenProgress()}finally{cloudProfileReady=ready}
   }
  });
  return {server_day:day.data,credited:result.receipt.dailyCredited,reward:result.receipt.dailyReward};
 }catch{if(same())recordCloudDiagnostic('wallet_pending',{reason:'daily'});return null}
}
const canonicalVictoryOutbox=createDurableCanonicalVictoryOutbox(localStorage,{
 onIssue:issue=>{
  recordCloudDiagnostic("canonical_outbox_storage",{reason:issue.kind});
 }
});
let lastOutboxDiagnosticFingerprint=null;
let lastOutboxDiagnosticOwner=null;
async function refreshCanonicalOutboxNotice(ownerId){
 try{
  const {Canonical:canonicalState,Legacy:legacyState,Wallet:walletState}=await inspectCommandOutboxes(ownerId);
  if(lumenUser?.id===ownerId){
   const safeIssues=['local_unavailable','indexed_unavailable','conflicting_copies','invalid_entry','retry_state_invalid','retry_state_unpersisted','retry_state_conflict','storage_unavailable'];
   const summarize=queue=>({pending:queue.pending?.length||0,retryable:queue.retryable?.length||0,pausedAuth:(queue.paused||[]).filter(entry=>entry.kind==='auth').length,pausedReview:(queue.paused||[]).filter(entry=>entry.kind==='review').length,authRequired:!!queue.authRequired,complete:!!queue.complete,issues:[...new Set(queue.issues||[])].filter(value=>safeIssues.includes(value)).sort()});
   const summary={canonical:summarize(canonicalState),legacy:summarize(legacyState),wallet:summarize(walletState)};
   const fingerprint=JSON.stringify(summary);
   if(typeof recordCloudDiagnostic==='function'&&(typeof lastOutboxDiagnosticFingerprint==='undefined'||fingerprint!==lastOutboxDiagnosticFingerprint||typeof lastOutboxDiagnosticOwner==='undefined'||lastOutboxDiagnosticOwner!==ownerId)){
    lastOutboxDiagnosticFingerprint=fingerprint;
    lastOutboxDiagnosticOwner=ownerId;
    recordCloudDiagnostic('outbox_state_summary',summary);
   }
  }
  const state={issues:[...canonicalState.issues,...legacyState.issues,...walletState.issues],paused:[...canonicalState.paused,...legacyState.paused],authRequired:canonicalState.authRequired||legacyState.authRequired,pending:[...canonicalState.pending,...legacyState.pending,...walletState.pending],retryable:[...canonicalState.retryable,...legacyState.retryable],complete:canonicalState.complete&&legacyState.complete&&walletState.complete};
  if(lumenUser?.id!==ownerId)return 0;
  updateHintButton();updateVerifyButton();
  if(typeof pendingNavigationEntries!=='undefined')pendingNavigationEntries=[...canonicalState.pending,...legacyState.pending];
  canonicalOutboxNotice=state.issues.some(kind=>["invalid_entry","conflicting_copies","retry_state_invalid","retry_state_conflict","retry_state_unpersisted"].includes(kind))||state.paused?.some(entry=>entry.kind==='review')?"attention":state.authRequired?"auth":state.pending.length?"pending":state.complete===false?"checking":null;
  // An unreadable backend may contain older intents even if the other is empty.
  const view=typeof syncPresentation==='undefined'?{status:'confirmed',failures:0}:syncPresentation.snapshot();
  const platform=/Android/i.test(globalThis.navigator?.userAgent||'')?(matchMedia('(display-mode: standalone)').matches?'android-pwa':'android-web'):/Windows|Mac|Linux/i.test(globalThis.navigator?.userAgent||'')?'desktop':'other';
  if(typeof outboxHealthReporter!=='undefined'&&!qaActive)void reportOutboxHealth({userId:ownerId,client:lumenSupabase,
   platform,version:document.getElementById('lumenAccountVersion')?.textContent||'unknown',pending:state.pending,
   failures:view.failures,state:view.status==='critical'?'critical':canonicalOutboxNotice==='attention'?'review':state.authRequired?'auth':state.pending.length?'pending':state.complete?'confirmed':'review'});
  updateAuthUI();const outstanding=(state.retryable??state.pending).length||(state.complete===false?1:0);outboxRetryWanted=outstanding>0;return outstanding;
 }catch(error){
  // #711: an account/session change during inspection is transient, not a
  // storage failure; the next refresh after hydration reads the right owner.
  if(error?.code==='SESSION_CHANGED')return 0;
  if(lumenUser?.id===ownerId){canonicalOutboxNotice="storage";updateAuthUI()}return 1}
}
function canReplayLegacyOutbox(){
 return canReplayCanonicalOutbox()&&!legacyCommandInFlight&&!legacyVictoryRetry&&
  ![ATTEMPT_STATES.RUNNING,ATTEMPT_STATES.PAUSED].includes(attemptEngine.snapshot()?.state);
}
async function retryPendingLegacyOutboxOnReconnect(){
 if(canonicalOutboxRetryInFlight||!canReplayLegacyOutbox())return false;
 const ownerId=lumenUser.id,client=lumenSupabase;
 const sameSession=()=>lumenUser?.id===ownerId&&lumenSupabase===client&&canReplayLegacyOutbox();
 // Share the canonical replay lock before any asynchronous durable read.
 canonicalOutboxRetryInFlight=true;
 try{
  const recovered=await replayLegacyVictoryOutbox(legacyVictoryOutbox,ownerId,
   (id,facts,op,options)=>commitLegacyVictoryCommand(client,id,facts,op,options).then(c=>{rememberLegacyAck(localStorage,ownerId,c?.receipt);return c}),
   {sessionValid:sameSession,recoverCommitted:entry=>recoverQueuedLegacyReceipt(ownerId,client,entry,sameSession),onIssue:issue=>recordCloudDiagnostic('legacy_outbox_recovery_pending',{reason:issue.kind})});
  if(!sameSession()||!recovered.length)return false;
  if(cloudProfileReady){location.reload();return true}
  // The receipt confirms only this operation. Divergent local state and the
  // global hydration failure remain untouched until audited reconciliation.
  recordCloudDiagnostic('legacy_outbox_isolated_recovered',{count:recovered.length,fullSync:false});
 }catch{recordCloudDiagnostic('legacy_outbox_reconnect_failed',{reason:'retry'})}
 finally{canonicalOutboxRetryInFlight=false}
 return false;
}
const canonicalRecovery=createCloudRetryScheduler({
 ready:()=>canReplayCanonicalOutbox()||canRetryPresentedVictory(),
 run:async()=>{
  if(pendingVictoryView)return retryPresentedVictory({automatic:true});
  const ownerId=lumenUser.id,client=lumenSupabase;
  if(legacyVictoryRetry){await legacyVictoryRetry();return (await refreshCanonicalOutboxNotice(ownerId))>0}
  if(await retryPendingLegacyOutboxOnReconnect())return false;
  if(lumenUser?.id!==ownerId||lumenSupabase!==client)return false;
  await retryPendingCanonicalOutboxOnReconnect();
  if(lumenUser?.id!==ownerId||lumenSupabase!==client)return false;
  return (await refreshCanonicalOutboxNotice(ownerId))>0;
 },
 onError:()=>recordCloudDiagnostic("canonical_outbox_reconnect_failed",{reason:"retry"})
});
// Reuse the existing bounded-backoff scheduler for acquisition-only hydration.
// Five autonomous retries per recovery window; Auth/online can wake it sooner.
// A missing protocol or structural refusal never enters this retry loop.
let acquisitionRecoveryAttempts=0;
const acquisitionRecovery=createCloudRetryScheduler({
 ready:()=>!qaActive&&!cloudProfileReady&&!authSessionPending&&acquisitionRecoveryAttempts<5&&
  navigator.onLine!==false&&document.visibilityState!=='hidden'&&
  canonicalRecoveryContext?.retryAcquisitions===true&&
  canonicalRecoveryContext.userId===lumenUser?.id&&canonicalRecoveryContext.client===lumenSupabase&&
  canonicalRecoveryContext.generation===cloudHydrationGeneration&&
  !['RUNNING','PAUSED'].includes(attemptEngine.snapshot()?.state),
 run:async()=>{
  const ownerId=lumenUser.id,client=lumenSupabase,generation=cloudHydrationGeneration;
  acquisitionRecoveryAttempts++;
  try{await hydrateCloudProfile();}
  finally{
   // A temporary read outage during the next hydration must not erase the
   // already established retry window. This grants no replay or wallet proof.
   if(!cloudProfileReady&&!canonicalRecoveryContext&&lumenUser?.id===ownerId&&lumenSupabase===client&&cloudHydrationGeneration===generation+1)
    canonicalRecoveryContext={userId:ownerId,client,generation:cloudHydrationGeneration,retryAcquisitions:true,confirmedQuestIds:[]};
  }
  return !cloudProfileReady;
 },
 onError:()=>recordCloudDiagnostic('acquisition_recovery_pending',{reason:'retry'})
});
async function retryAccountCloudSync({sessionValid=()=>true}={}){
 if(!sessionValid())return;
 const ownerId=lumenUser?.id,client=lumenSupabase;
 if(!ownerId){location.reload();return}
 try{await canonicalVictoryOutbox.resume(ownerId,{kind:'all'});if(!sessionValid()||lumenUser?.id!==ownerId||lumenSupabase!==client)return;await legacyVictoryOutbox.resume(ownerId,{kind:'all'})}
 catch{recordCloudDiagnostic("canonical_outbox_resume_pending",{reason:"storage"});canonicalOutboxNotice="attention";updateAuthUI();return}
 if(!sessionValid()||lumenUser?.id!==ownerId||lumenSupabase!==client)return;
 canonicalRecovery.cancel();location.reload();
}
async function resumeCanonicalAfterAuthRefresh(ownerId,client){
 if(qaActive||!ownerId||lumenUser?.id!==ownerId||lumenSupabase!==client||authSessionPending)return;
 const sameSession=()=>lumenUser?.id===ownerId&&lumenSupabase===client&&!qaActive&&!authSessionPending&&sessionStorage.getItem("lumenPasswordRecoveryPending")!=="1";
 try{
  if(sessionStorage.getItem("lumenPasswordRecoveryPending")==="1")return;
  if(!(await canonicalVictoryOutbox.inspect(ownerId)).authRequired||!sameSession())return;
  if(!(await loadVerifiedProfile(client,{userId:ownerId}))||!sameSession())return;
  await canonicalVictoryOutbox.resume(ownerId,{kind:'auth'});
  if(!sameSession())return;
  await refreshCanonicalOutboxNotice(ownerId);canonicalRecovery.schedule();
 }catch{if(sameSession())recordCloudDiagnostic("canonical_outbox_resume_pending",{reason:"auth_or_storage"})}
}
async function resumeLegacyAfterAuthRefresh(ownerId,client){
 const sameSession=()=>!!ownerId&&lumenUser?.id===ownerId&&lumenSupabase===client&&!qaActive&&!authSessionPending&&sessionStorage.getItem('lumenPasswordRecoveryPending')!=='1';
 try{
  if(!sameSession()||!(await legacyVictoryOutbox.inspect(ownerId)).authRequired||!sameSession())return;
  if(!(await loadVerifiedProfile(client,{userId:ownerId}))||!sameSession())return;
  await legacyVictoryOutbox.resume(ownerId,{kind:'auth'});
  if(!sameSession())return;
  await refreshCanonicalOutboxNotice(ownerId);canonicalRecovery.schedule();
 }catch{if(sameSession())recordCloudDiagnostic('legacy_outbox_resume_pending',{reason:'auth_or_storage'})}
}
async function resumeOfflineAfterAuth(ownerId,client){
 const same=()=>lumenUser?.id===ownerId&&lumenSupabase===client&&navigator.onLine===false&&offlineQuestAccessContext().verifiedSession;
 if(!same())return;
 try{
  await refreshCanonicalOutboxNotice(ownerId);
  if(!same())return;
  refreshJourney();updateHintButton();
  resumeCanonicalVictoryAfterHydration(ownerId,client);
 }catch{if(same())recordCloudDiagnostic('offline_resume_pending',{reason:'storage'})}
}
function resumeCanonicalVictoryAfterHydration(ownerId,client){
 const questId=canonicalActiveQuest?.id,index=levelIndex,attempt=attemptEngine.snapshot();
 if(!attempt?.attemptId)return;
 setTimeout(()=>{
  const ready=cloudProfileReady||(typeof navigator!=='undefined'&&navigator.onLine===false&&offlineQuestAccessContext().verifiedSession);
  if(qaActive||celebrated||!ready||authSessionPending||
   lumenUser?.id!==ownerId||lumenSupabase!==client||(questId&&canonicalResumeOwner!==ownerId)||
   canonicalActiveQuest?.id!==questId||levelIndex!==index||attemptEngine.snapshot()?.attemptId!==attempt.attemptId||
   (attemptEngine.snapshot()?.resetCount||0)!==(attempt.resetCount||0))return;
  try{if(sessionStorage.getItem('lumenPasswordRecoveryPending')==='1')return}catch{return}
  // The ordinary renderer validates the live Guardians before capturing a win.
  render();
 },0);
}
async function celebrateCanonicalSuccess(){
 const q=canonicalActiveQuest;if(!q||celebrated||pendingVictoryView)return;
 const celestialBefore=captureCelestialProgress(lumenProgress,q,canonicalQuestList());
 if(!qaActive&&!lumenUser&&authSessionPending){msg.textContent="Restauration du compte en cours. Ta grille est conserv\u00e9e.";return}
 // #1365: a guest plays beyond the discovery quests. Its win is applied on the device
 // (as for quests 1 to 6, no shard granted), then ranked through its own session.
 const guestVictory=!qaActive&&!lumenUser;
 const seconds=activeGameSeconds(),attempt=attemptEngine.snapshot();
 if(attempt?.rankingVersion===1)stageRanking();
 const victoryOwner=lumenUser?.id,victoryClient=lumenSupabase;
 const capture={userId:victoryOwner,client:victoryClient,questId:q.id,attemptId:attempt?.attemptId,resetCount:attempt?.resetCount||0};
 if(canonicalVictoryInFlight&&Object.keys(capture).every(key=>canonicalVictoryInFlight[key]===capture[key]))return;
 canonicalVictoryInFlight=capture;
 let victoryStage='context',slowVictoryTimer=null,earlyPendingShown=false;const victoryStartedAt=Date.now();
 try{
 const victoryGeneration=cloudHydrationGeneration;
 const sameVictoryContext=()=>cloudHydrationGeneration===victoryGeneration&&lumenUser?.id===victoryOwner&&lumenSupabase===victoryClient&&canonicalActiveQuest?.id===q.id&&attemptEngine.snapshot()?.attemptId===attempt?.attemptId&&(attemptEngine.snapshot()?.resetCount||0)===(attempt?.resetCount||0);
 const assisted=!!attempt?.assistanceUsed||hintUsedInAttempt();
 const run={...performanceAttempt({questIndex:q.ordinal-1,seconds,assistanceUsed:assisted,mistakeCommitted:!!attempt?.mistakeCommitted}),qualifying:!!attempt?.qualifying};
 const qualifying=!!attempt?.qualifying;
 const badges={speed:qualifying&&run.speed,autonomy:qualifying&&run.autonomy,noError:qualifying&&run.noError,mastery:qualifying&&run.mastery};
 const priorBadges=lumenProgress.canonicalQuestState?.[q.id]?.badges||{};
 const priorRecords=structuredClone(questPerformanceRecord(q,lumenProgress));
 const facts={seconds,assistanceUsed:assisted,mistakeCommitted:!!attempt?.mistakeCommitted,qualifying,
  hintUsed:hintUsedInAttempt(),challengeFailed:!!questFailed,qualifiedDay:localCalendarDay(),qualifiedAt:new Date(attempt?.startedAt||Date.now()).toISOString(),...capturedTiming()};
 const reward={badges,performance:{bestTime:seconds,assisted,seconds},stars:questRewardDefinition(q).stars,facts};
 let committed,durableIntent=null,confirmedBadges=badges,reusedVictory=false;
 try{
  if(qaActive||guestVictory){const profile=structuredClone(lumenProgress),outcome=applyQuestVictory(profile,q,facts,{grantShards:false});if(outcome.dailyQualified)grantDaily(profile,localCalendarDay(),{rewards:false});committed={profile,outcome,newlyCompleted:outcome.firstCompletion}}
  else{
   if(!lumenUser)throw Error("Compte requis pour sauvegarder la victoire");
   // Even when cloud hydration is unavailable, capture the victory BEFORE
   // awaiting readiness. Closing an offline PWA must not lose its sole intent.
   const ownerId=lumenUser.id;
   const ownerClient=lumenSupabase;
   const operationId=attemptOperationId(attempt);
   victoryStage='pending_read';
   const existing=operationId?(await canonicalVictoryOutbox.pending(ownerId)).find(entry=>entry.operationId===operationId&&entry.questId===q.id):null;
   reusedVictory=!!existing;
   if(!sameVictoryContext())return;
   const queuedReward=existing?.reward||reward;
   victoryStage='enqueue';
   const pending=await canonicalVictoryOutbox.enqueue(ownerId,q.id,queuedReward,{operationId});
   durableIntent=pending;
   confirmedBadges=pending.reward.badges||{};
   if(!sameVictoryContext())return;
   canonicalOutboxNotice="pending";
   updateAuthUI();
   canonicalRecovery.schedule();
   // #697: on a slow network the durably captured win is shown as pending while
   // the command continues; a later server confirmation upgrades it in place.
   slowVictoryTimer=setTimeout(()=>{
    if(canonicalVictoryInFlight!==capture||!sameVictoryContext()||pendingVictoryView)return;
    earlyPendingShown=true;recordCloudDiagnostic('victory_pending_shown',{reason:'slow_network',stage:victoryStage});
    presentPendingVictory(q.id,pending.operationId);
   },SLOW_VICTORY_PENDING_MS);
   victoryStage='readiness';
   // Never start a cloud receipt read or command while the device reports offline.
   // The immutable intent has already been durably captured for replay.
   if(typeof navigator!=="undefined"&&navigator.onLine===false)throw Error("Victoire conservée localement, appareil hors ligne");
   if(!cloudProfileReady)throw Error("Victoire conservée localement, cloud non prêt");
   if(cloudProfileDirty&&!(await confirmCloudReward({durable:true})))throw Error('Verified baseline pending');
   if(!sameVictoryContext())return;
   victoryStage='receipt_read';
   const recovered=operationId?await loadCommittedCanonicalAttempt(ownerClient,q,operationId,{userId:ownerId,sessionValid:sameVictoryContext}):null;
   if(!sameVictoryContext())return;
   if(recovered){
    victoryStage='receipt_archive';
    await canonicalVictoryOutbox.archiveRecreatedCapture(ownerId,pending,recovered,{sessionValid:sameVictoryContext});
    if(!sameVictoryContext())return;
    committed=recovered;confirmedBadges=recovered.reward.badges;
    recordCloudDiagnostic('canonical_attempt_receipt_recovered',{archivedCapture:true});
   }else{
   victoryStage='command';
   committed=await commitCanonicalVictory(ownerClient,q.id,pending.reward,{operationId:pending.operationId,userId:ownerId,sessionValid:sameVictoryContext,base:cloudProfileBaseline});
   if(!sameVictoryContext())return;
   if(!committed.profile?.canonicalQuestState?.[q.id]?.solved)throw Error("Victoire non confirmée par le cloud");
   // Remote victory was read back successfully. A local quota/storage error
   // when clearing the outbox must not make the player replay a saved win.
   // The retained intent is harmless: CAS replay sees solved and won't re-award.
   try{await canonicalVictoryOutbox.acknowledge(ownerId,q.id,pending.reward,pending.operationId)}catch(error){
    console.warn("Canonical outbox cleanup deferred",error);
    recordCloudDiagnostic("canonical_outbox_cleanup_pending",{reason:"storage"});
   }
   if(!sameVictoryContext())return;
   }
  }
 }catch(error){
  if(!sameVictoryContext())return;
  console.error("Canonical victory not saved",error);
  recordCloudDiagnostic('canonical_victory_failed',{stage:victoryStage,errorCode:classifyCanonicalRecoveryError(error).code,reason:error?.code==='OUTBOX_CONFLICT'||error?.message==='Operation identity reused with different evidence'?'operation_conflict':durableIntent?'intent_recorded':'capture_unconfirmed'});
  if(durableIntent){try{await canonicalVictoryOutbox.pause(victoryOwner,durableIntent,error)}catch{recordCloudDiagnostic('canonical_outbox_pause_pending',{reason:'storage'})}}
  if(!sameVictoryContext())return;
  let locallySaved=false;
  try{locallySaved=!!lumenUser&&!!durableIntent&&(await canonicalVictoryOutbox.pending(lumenUser.id)).some(entry=>entry.operationId===durableIntent.operationId&&entry.questId===q.id)}catch(readError){
   recordCloudDiagnostic("canonical_outbox_read_failed",{reason:"integrity"});
  }
  msg.textContent=locallySaved
   ?t('victory.localPendingSync')+(classifyCanonicalRecoveryError(error).kind==='auth'?" "+t('victory.reconnect'):"")
   :t('victory.localUnconfirmed');
  if(!qaActive&&lumenUser)await refreshCanonicalOutboxNotice(lumenUser.id);
  updateAuthUI();
  if(locallySaved){presentPendingVictory(q.id,durableIntent.operationId);syncPresentation.failed({durable:true})}
  else syncPresentation.failed({durable:false});
  return;
 }
 // Install only the acknowledged profile; never optimistically mutate a
 // legacy quest or attempt to upload new IDs as numeric puzzle IDs.
 clearTimeout(slowVictoryTimer);
 // #697: privacy-safe duration from local detection to server confirmation.
 if(!qaActive)recordCloudDiagnostic('victory_sync_timing',{kind:'canonical',ms:Date.now()-victoryStartedAt,pendingShown:earlyPendingShown});
 // #682 (I): a pending victory shown on the single result screen is confirmed in place.
 const upgradeInPlace=pendingRevealOpen(q.id);
 if(earlyPendingShown){
  // Upgrade the provisional pending view into the confirmed celebration.
  document.getElementById('successRetry').textContent='↻ Réessayer';
  if(durableIntent)pendingNavigationEntries=pendingNavigationEntries.filter(e=>e.operationId!==durableIntent.operationId);
  recordCloudDiagnostic('victory_pending_upgraded',{reason:'confirmed'});
 }
 lumenProgress=committed.profile;pendingVictoryView=null;syncPresentation.acknowledged();syncPresentation.celebration(true);
 prepareCelestialVictory(celestialBefore,q,committed.newlyCompleted,reusedVictory||committed.alreadySaved);
 if(!qaActive&&lumenUser)void refreshCanonicalOutboxNotice(lumenUser.id);
 if(!qaActive&&lumenUser){cloudProfileBaseline=cloneConfirmedProfile(committed.profile)}
 if(guestVictory){noteGuestInviteMoment(q,committed.newlyCompleted);void recordGuestRankedVictory(q,attempt)}
 const previousCloudReady=cloudProfileReady;
 cloudProfileReady=false;try{saveLumenProgress()}catch(error){recordCloudDiagnostic("canonical_local_cache_pending",{reason:"storage"})}finally{cloudProfileReady=previousCloudReady}
 trackAttemptEvent("attempt_completed",{outcome:"success",canonical_id:q.id,first_completion:committed.newlyCompleted});
 celebrated=true;attemptEngine.complete();clearInterval(timer);pauseGameClock();clock();
 endgamePending=committed.newlyCompleted&&canonicalCampaignComplete(lumenProgress);
 const completedPack=playerMapModel().skies.flatMap(s=>s.packs).find(pack=>pack.id===q.packId);
 adventurePending=committed.newlyCompleted&&!endgamePending&&canonicalScopeProgress(lumenProgress,{packId:q.packId}).complete?completedPack:null;
 board.classList.add("win");
 document.getElementById("successTitle").textContent=t('results.victory.title',{quest:q.ordinal});
 const confirmedRun=committed.outcome?.savedPerformance?.run??run;
 const referenceSeconds=committed.receipt?.request?.facts?.seconds??committed.receipt?.performance?.seconds??seconds;
 const referenceAssisted=committed.receipt?.request?.facts?.assistanceUsed??committed.receipt?.performance?.assisted??assisted;
 const earnedLabels=['speed','autonomy','noError','mastery']
  .filter(key=>confirmedBadges[key]&&!priorBadges[key]&&committed.profile.canonicalQuestState[q.id].badges?.[key])
  .map(key=>t('results.'+key));
 const rewardsCopy=committed.newlyCompleted?[
  t('results.victory.xp',{xp:committed.outcome?(facts.hintUsed?10:15):(confirmedBadges.autonomy?15:10)}),
  t('results.starsEarned',{count:reward.stars})
 ]:[t('results.victory.alreadyWon')];
 document.getElementById("successSub").textContent=[...rewardsCopy,...earnedLabels,t('results.victory.saved')].join(" · ");
 const referenceFacts=committed.receipt?.request?.facts??facts;
 document.getElementById("successTime").textContent=formatDuration(officialResult({...referenceFacts,...(!referenceFacts.timing&&!reusedVictory?{timing:attemptTiming(attempt)}:{})}).score);
 renderRecordResult(document.getElementById('successRecord'),committed.outcome?.priorPerformance??priorRecords,questPerformanceRecord(q,lumenProgress),referenceFacts,formatDuration,{reused:reusedVictory,t,quest:q});
 configureVictoryChallenge({priorPerformance:committed.outcome?.priorPerformance,run:confirmedRun,firstCompletion:committed.newlyCompleted,cooldownMs:questCooldownRemaining(q),
  snapshot:challengeSnapshot({quest:q,gridRevision:attemptEngine.snapshot()?.gridRevision??q.gridRevision??0,seconds:referenceSeconds,run:confirmedRun,assistanceUsed:referenceAssisted})});
 noteChallengeInviteMoment(q,committed.newlyCompleted);noteFriendsShare(q);
 const achievements=document.getElementById("successAchievement");if(achievements){achievements.hidden=false;renderSuccessAchievement()}
 const verifiedBadges=Object.fromEntries(['autonomy','speed','noError','mastery'].map(key=>[key,!!committed.profile.canonicalQuestState[q.id].badges?.[key]]));
 renderSuccessRewards(committed.newlyCompleted?reward.stars:0,{run:confirmedRun,badges:verifiedBadges,qualifying:confirmedRun.qualifying},priorBadges,questCooldownRemaining(q));
 const rewards=document.getElementById("successRewards");if(rewards)rewards.hidden=false;
 const challenge=document.getElementById("questResult"),bonus=questRewardDefinition(q).bonus;
 if(challenge){challenge.hidden=!bonus;if(bonus){const passed=!!committed.outcome?.questPassed,owned=!!lumenProgress.stars?.[bonus.id];challenge.className='quest-result '+(passed||owned?'success':'fail');challenge.textContent=t(passed?'results.victory.bonusWon':owned?'results.victory.bonusOwned':'results.victory.bonusLost')}}
 document.getElementById("successNew").textContent=t('board.nextQuest');
 configureSuccessFeedback(false);
 refreshJourney();
 if(!celestialPending&&!upgradeInPlace)launchWinStar(committed.newlyCompleted?1:0);
 const reveal=()=>{if(canonicalActiveQuest?.id===q.id&&celebrated)showSkyReveal(null,null,{quest:q,newlyCompleted:committed.newlyCompleted})};
 reveal(); // #1316: at once; the new star is born on the result screen.
 }finally{clearTimeout(slowVictoryTimer);if(canonicalVictoryInFlight===capture)canonicalVictoryInFlight=null;if(pendingVictoryView)canonicalRecovery.schedule();}
}

const legacyVictoryOutbox=createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Legacy',onIssue:issue=>recordCloudDiagnostic('legacy_outbox_storage',{reason:issue.kind})});
async function captureLegacyCommandVictory(){
 if(legacyVictoryBusy)return {handled:true};
 const ownerId=lumenUser?.id,client=lumenSupabase,index=levelIndex,attempt=attemptEngine.snapshot();
 const quest=canonicalQuestForLegacy(index),attemptId=attempt?.attemptId,resetCount=attempt?.resetCount||0,generation=cloudHydrationGeneration;
 const sameContext=()=>cloudHydrationGeneration===generation&&lumenUser?.id===ownerId&&lumenSupabase===client&&!authSessionPending&&!qaActive&&levelIndex===index&&attemptEngine.snapshot()?.attemptId===attemptId&&(attemptEngine.snapshot()?.resetCount||0)===resetCount;
 let intent=null,victoryStage='context',slowVictoryTimer=null,earlyPendingShown=false;const victoryStartedAt=Date.now();
 legacyVictoryBusy=true;
 legacyVictoryRetry=null;
 try{
  if(!quest||!attempt?.attemptId||!client)throw Error('Victory context unavailable');
  const operationId=attemptOperationId(attempt);
  const prior=(await legacyVictoryOutbox.pending(ownerId)).find(e=>e.operationId===operationId);
  if(!sameContext())return {handled:true};
  const facts=prior?.reward.facts||{seconds:activeGameSeconds(),assistanceUsed:!!attempt.assistanceUsed,mistakeCommitted:!!attempt.mistakeCommitted,qualifying:!!attempt.qualifying,hintUsed:hintUsedInAttempt(),challengeFailed:!!questFailed,qualifiedDay:localCalendarDay(),qualifiedAt:new Date(attempt.startedAt||Date.now()).toISOString(),...capturedTiming()};
  // #1010: a cold start re-celebrates the restored, already-won board before the
  // cloud profile is ready. A run the server already acknowledged is shown as
  // saved instead of being captured, replayed and reloaded again.
  const acknowledged=!prior&&findLegacyAck(localStorage,ownerId,operationId,quest.id);
  if(acknowledged){
   recordCloudDiagnostic('legacy_victory_already_acknowledged',{count:1});
   pendingVictoryView=null;syncPresentation.acknowledged();syncPresentation.celebration(true);
   return {handled:true,saved:true,outcome:acknowledged.outcome,facts:acknowledged.facts,recovered:true};
  }
  if(!cloudProfileReady||(typeof navigator!=="undefined"&&navigator.onLine===false)){
   // A held replay needs only local durability. A capability read can hang
   // offline and must never delay the sole immutable capture of this run.
   victoryStage='durable_capture';
   intent=await legacyVictoryOutbox.enqueue(ownerId,quest.id,{facts},{operationId});
   if(!sameContext())return {handled:true};
   victoryStage='baseline';throw Error('Verified baseline pending');
  }
  victoryStage='capability';
  let capabilityFailure;
  try{if(!(await legacyCommandsSupported(client))){if(!sameContext())return {handled:true};if(prior||lumenProgress.legacyVictoryRevision||!cloudProfileReady)throw Error('Command server unavailable; intent preserved');return {handled:false}}}catch(error){capabilityFailure=error}
  if(!sameContext())return {handled:true};
  // A solved board can survive acknowledgement and document restart. Look up
  // that run before capturing new elapsed time for an already immutable ID.
  if(!prior&&!capabilityFailure&&cloudProfileReady){
   const before=structuredClone(lumenProgress);
   let restored;
   try{restored=await loadCommittedLegacyAttempt(client,quest.id,operationId,{userId:ownerId,sessionValid:sameContext})}
   catch(error){capabilityFailure=error}
   if(!sameContext())return {handled:true};
   if(restored){
    rememberLegacyAck(localStorage,ownerId,restored.receipt);
    if(!sameCloudProfile(before,lumenProgress)||!sameCloudProfile(before,restored.profile))throw Error('Restored victory requires reconciliation');
    pendingVictoryView=null;syncPresentation.acknowledged();syncPresentation.celebration(true);
    return {handled:true,saved:true,outcome:restored.receipt.outcome,facts:restored.receipt.request.facts,recovered:true};
   }
  }
  // Before rewards, network mutation, completed attempt or victory animation.
  victoryStage='durable_capture';
  intent=await legacyVictoryOutbox.enqueue(ownerId,quest.id,{facts},{operationId});
  if(!sameContext())return {handled:true};
  // #697: same slow-network pending card as canonical quests (see celebrateCanonicalSuccess).
  const durable=intent;
  slowVictoryTimer=setTimeout(()=>{
   if(!legacyVictoryBusy||!sameContext()||pendingVictoryView)return;
   earlyPendingShown=true;recordCloudDiagnostic('victory_pending_shown',{reason:'slow_network',stage:victoryStage});
   presentPendingVictory(quest.id,durable.operationId);
  },SLOW_VICTORY_PENDING_MS);
  if(capabilityFailure)throw capabilityFailure;
  victoryStage='baseline';
  if(!cloudProfileReady||canonicalOutboxRetryInFlight||(cloudProfileDirty&&!(await flushCloudProfile())))throw Error('Verified baseline pending');
  if(!sameContext())return {handled:true};
  const before=structuredClone(lumenProgress);
  if(cloudProfileTimer!==null){clearTimeout(cloudProfileTimer);cloudProfileTimer=null}
  legacyCommandInFlight=true;
  victoryStage='command';
  const committed=await commitLegacyVictoryCommand(client,quest.id,intent.reward.facts,intent.operationId,{userId:ownerId,sessionValid:sameContext,base:cloudProfileBaseline});
  rememberLegacyAck(localStorage,ownerId,committed.receipt);
  if(!sameContext())return {handled:true};
  // An asynchronous hint/spend/preference edit must never be lost by installing
  // an older in-memory copy. Keep both the receipt and local evidence for review.
  victoryStage='projection';
  if(!sameCloudProfile(before,lumenProgress))throw Error('Local changes during command; reconciliation required');
  lumenProgress=committed.profile;cloudProfileBaseline=cloneConfirmedProfile(committed.profile);cloudProfileFailure=null;cloudProfileDirty=false;
  const ready=cloudProfileReady;cloudProfileReady=false;try{saveLumenProgress()}finally{cloudProfileReady=ready}
  try{await legacyVictoryOutbox.acknowledge(ownerId,quest.id,intent.reward,intent.operationId)}catch{recordCloudDiagnostic('legacy_outbox_cleanup_pending',{reason:'storage'})}
  if(!sameContext())return {handled:true};
  clearTimeout(slowVictoryTimer);
  recordCloudDiagnostic('victory_sync_timing',{kind:'legacy',ms:Date.now()-victoryStartedAt,pendingShown:earlyPendingShown});
  if(earlyPendingShown){
   document.getElementById('successRetry').textContent='↻ Réessayer';
   const achievement=document.getElementById('successAchievement');if(achievement)achievement.hidden=false;
   pendingNavigationEntries=pendingNavigationEntries.filter(e=>e.operationId!==intent.operationId);
   recordCloudDiagnostic('victory_pending_upgraded',{reason:'confirmed'});
  }
  pendingVictoryView=null;syncPresentation.acknowledged();syncPresentation.celebration(true);
  return {handled:true,saved:true,outcome:committed.receipt.outcome,facts:intent.reward.facts,recovered:!!prior};
 }catch(error){
  if(!sameContext())return {handled:true};
  if(intent){try{await legacyVictoryOutbox.pause(ownerId,intent,error)}catch{recordCloudDiagnostic('legacy_outbox_pause_pending',{reason:'storage'})}}
  msg.textContent=intent?t('victory.localPendingSync')+(classifyCanonicalRecoveryError(error).kind==='auth'?' '+t('victory.reconnect'):''):t('victory.localUnconfirmedShort');
  const retry=document.createElement('button');retry.textContent=t('results.victory.retrySave');
  retry.onclick=async()=>{
   if(!sameContext()||retry.disabled)return;
   retry.disabled=true;
   try{
    // A durable victory can safely use the same fresh hydration as the menu.
    // Resending with a blocked baseline cannot repair readiness or a conflict.
    if(intent)await retryAccountCloudSync({sessionValid:sameContext});
    else{retry.remove();await celebrateSuccess()}
   }finally{retry.disabled=false}
  };msg.append(' ',retry);
  // #960: the player can report a save that could not be confirmed.
  if(typeof reportProblemButton==='function')msg.append(' ',reportProblemButton(intent?'victory_pending_sync':'victory_local_unconfirmed','victory'));
  recordCloudDiagnostic('legacy_victory_pending',{durable:!!intent,stage:victoryStage,errorCode:classifyCanonicalRecoveryError(error).code});
   if(intent){presentPendingVictory(quest.id,intent.operationId);syncPresentation.failed({durable:true})}else syncPresentation.failed({durable:false});
  if(intent)legacyVictoryRetry=async()=>{if(!sameContext()){legacyVictoryRetry=null;return}const state=await legacyVictoryOutbox.inspect(ownerId);if(state.retryable.some(e=>e.operationId===intent.operationId))await celebrateSuccess()};
  return {handled:true};
 }finally{clearTimeout(slowVictoryTimer);legacyCommandInFlight=false;legacyVictoryBusy=false;if(cloudProfileDirty)scheduleCloudProfile();void refreshCanonicalOutboxNotice(ownerId);canonicalRecovery.schedule()}
}

// #1294: a guest's win reaches the rankings through its own session: the server
// receipt (same validation as an account) first, then the ranking capture.
async function recordGuestRankedVictory(quest,attempt){
 if(lumenUser||qaActive||!guestRanking||!quest||socialChallenge||learningReplayActive()||attempt?.rankingVersion!==1||!attempt.attemptId)return;
 const facts={seconds:activeGameSeconds(),assistanceUsed:!!attempt.assistanceUsed,mistakeCommitted:!!attempt.mistakeCommitted,qualifying:!!attempt.qualifying,hintUsed:(attempt.helpUses?.hint||0)>0,challengeFailed:!!questFailed,qualifiedDay:localCalendarDay(),qualifiedAt:new Date(attempt.startedAt||Date.now()).toISOString(),...(officialTimingSupported(lumenSupabase)||guestRankingSession()?{timing:attemptTiming(attempt)}:{})};
 const {attemptId,mode,runSegment,resetCount,startedAt,rankingVersion,helpUses,qualifying}=attempt;
 const capture={quest:{id:quest.id,gridRevision:quest.gridRevision},attempt:{attemptId,mode,runSegment,resetCount,startedAt,rankingVersion,helpUses,qualifying}};
 const frozen={...facts,timing:facts.timing??attemptTiming(attempt)};
 try{
  if(!guestRanking.enqueue(quest.id,frozen,attemptOperationId(attempt),capture))return;
  await recoverGuestWins(()=>{if(!facts.timing)keepGuestOfficialTime(quest,frozen)});
 }catch{recordCloudDiagnostic('guest_victory_pending',{reason:'storage'})}
}
// #1365: a guest's queued win goes through the command of its quest, as for an account:
// the legacy victory for the historical quests, the quest command for the others.
function commitGuestVictory(client,questId,facts,operationId,options){
 const quest=canonicalQuestList().find(q=>q.id===questId);
 if(quest&&quest.legacyIndex===null)return commitGuestQuestCommand(client,quest,{facts},operationId,options);
 return commitGuestLegacyVictory(client,questId,facts,operationId,options);
}
// The device's record of a win already applied without its official time (never worse).
function keepGuestOfficialTime(quest,facts){
 const record=quest.legacyIndex===null?null:lumenProgress.performances?.[quest.legacyIndex];
 if(lumenUser||qaActive||!record)return;
 try{record.officialTimes=mergeOfficialTimes(record.officialTimes,{[facts.timing.gridRevision]:officialResult(facts).score});saveLumenProgress()}catch{}
}
// Sign-in on this browser: the account claims the guest's ranked performances once.
async function claimGuestRanking(){
 const owner=lumenUser?.id,client=lumenSupabase;
 if(!owner||!client||qaActive||!guestRanking)return;
 const result=await guestRanking.merge(client).catch(()=>null);
 if(result?.status==='merged'&&lumenUser?.id===owner)recordCloudDiagnostic('guest_ranking_merged',{scores:Number(result.scores)||0,kept:Number(result.kept)||0});
}
async function celebrateSuccess(){
 if(celebrated||pendingVictoryView)return;
 if(authSessionPending&&!qaActive){msg.textContent="Restauration du compte en cours. Ta grille est conservée.";return}
 haptic([28,45,38]);
 if(socialChallenge){celebrateSocialChallengeSuccess();return}
 if(canonicalActiveQuest){await celebrateCanonicalSuccess();return}
 if(learningReplayActive()){celebrateLearningReplaySuccess();return}
 if(attemptEngine.snapshot()?.rankingVersion===1)stageRanking();
 const celestialQuest=canonicalQuestForLegacy(levelIndex),celestialBefore=captureCelestialProgress(lumenProgress,celestialQuest,canonicalQuestList());
 let commanded=null,confirmedFacts=null,recoveredVictory=false;
 if(lumenUser&&!qaActive){const result=await captureLegacyCommandVictory();if(result.handled&&!result.saved)return;if(result.saved){commanded=result.outcome;confirmedFacts=result.facts;recoveredVictory=!!result.recovered}}
 const facts=confirmedFacts||{seconds:activeGameSeconds(),assistanceUsed:!!attemptEngine.snapshot()?.assistanceUsed,mistakeCommitted:!!attemptEngine.snapshot()?.mistakeCommitted,qualifying:!!attemptEngine.snapshot()?.qualifying,hintUsed:hintUsedInAttempt(),challengeFailed:!!questFailed,qualifiedDay:localCalendarDay(),qualifiedAt:new Date().toISOString(),...capturedTiming()};
 const outcome=commanded||applyLegacyVictory(lumenProgress,levelIndex,facts,{grantShards:false});
 if(!commanded)void recordGuestRankedVictory(celestialQuest,attemptEngine.snapshot());
 const {firstCompletion,questPassed,skyEarnedBefore,priorPerformance,priorBadges,savedPerformance,dailyQualified}=outcome;
 noteGuestInviteMoment(celestialQuest,firstCompletion);
 const earnedThisRun=outcome.stars,generatedQuest=levelIndex>=campaignQuestCount(),ch=generatedQuest?null:bonusChallengeFor(levelIndex);
 trackAttemptEvent('attempt_completed',{outcome:'success',first_completion:firstCompletion,hint_uses:hintUsesThisGame,verify_uses:verifyUsesThisGame,auto_marking_used:!!autoUsedThisGame});
 trackLumenEvent('puzzle_complete',levelIndex+1,currentAttemptAnalytics({duration_seconds:facts.seconds,hint_used:!!usedHintThisGame,first_completion:firstCompletion}));
 celebrated=true;attemptEngine.complete();
 const playedPack=packForLegacyQuest(levelIndex),adventureQuests=playedPack?canonicalPackQuests(playedPack.id):[];
 adventurePending=firstCompletion&&playedPack&&!canonicalCampaignComplete(lumenProgress)&&adventureQuests.length>0&&adventureQuests.every(q=>questIsCompleted(lumenProgress,q.id))?playedPack:null;
 endgamePending=firstCompletion&&canonicalCampaignComplete(lumenProgress);
 configureVictoryChallenge({priorPerformance,run:savedPerformance.run,firstCompletion,cooldownMs:questCooldownRemaining(canonicalQuestForLegacy(levelIndex)),snapshot:challengeSnapshot({questIndex:levelIndex,gridRevision:attemptEngine.snapshot()?.gridRevision??0,seconds:facts.seconds,run:savedPerformance.run,assistanceUsed:!!attemptEngine.snapshot()?.assistanceUsed})});
 noteChallengeInviteMoment(celestialQuest,firstCompletion);noteFriendsShare(celestialQuest);
 if(dailyQualified&&!commanded)completeDaily();
 renderSuccessRewards(earnedThisRun,savedPerformance,priorBadges,questCooldownRemaining(canonicalQuestForLegacy(levelIndex)));renderSuccessAchievement();
 renderRecordResult(document.getElementById('successRecord'),priorPerformance,lumenProgress.performances[levelIndex],facts,formatDuration,{t});
 if(commanded){renderDaily()}
 else{
  saveLumenProgress();
  if(!(await confirmCloudReward()))return;
  if(firstCompletion)void cloudSavePuzzle(levelIndex).then(result=>{if(!result?.ok&&lumenUser&&!qaActive){recordCloudDiagnostic('legacy_mirror_failed',{kind:result?.reason||'unknown',pending:1});preserveUnsyncedCloudProgress('legacy-mirror-failed')}});
 }
 if(firstCompletion){setTimeout(maybeOfferInstall,1600);setTimeout(maybeOfferPush,5200)}
 refreshJourney();
 pauseGameClock();
 prepareCelestialVictory(celestialBefore,celestialQuest,firstCompletion,recoveredVictory);
 // #682 (I): a pending legacy victory already on screen is confirmed in place.
 const upgradeInPlace=pendingRevealOpen(celestialQuest?.id);
 if(!celestialPending&&!upgradeInPlace)launchWinStar(earnedThisRun);
 clearInterval(timer);
 clock();
 board.classList.add("win");
 board.querySelectorAll(".cell").forEach((cell,i)=>{cell.style.setProperty("--victory-delay",(i*18)+"ms");cell.classList.add("victory-wave")});
 setTimeout(()=>board.querySelectorAll(".cell").forEach(cell=>cell.classList.remove("victory-wave")),1500);
 document.getElementById("successTime").textContent=formatDuration(officialResult({...facts,...(!facts.timing&&!recoveredVictory?{timing:attemptTiming(attemptEngine.snapshot())}:{})}).score);
 const qr=document.getElementById("questResult");if(ch){qr.hidden=false;qr.className="quest-result "+(questPassed||lumenProgress.stars[ch.id]?"success":"fail");qr.textContent=questPassed?t('results.victory.bonusWon'):lumenProgress.stars[ch.id]?t('results.victory.bonusOwned'):t('results.victory.bonusLost')}else qr.hidden=true;
 const m=canonicalQuestMilestone(canonicalQuestForLegacy(levelIndex)),sub=document.getElementById("successSub");if(sub)sub.textContent=m?(m.kind==="boss"?(canonicalScopeProgress(lumenProgress,{constellationId:canonicalQuestForLegacy(levelIndex).constellationId}).complete?"Défi final réussi · constellation complétée":"Dernière quête réussie · des quêtes restent à accomplir"):"Étape intermédiaire réussie"):(questPassed?"Quête réussie · +25 XP":"Ton ciel progresse");
 if(activeQuestOrdinal()===1&&sub)sub.textContent='Marquage manuel compris ! Continue avec les marques et le glissé.';
 if(levelIndex<=1)try{localStorage.setItem(qaActive?"lumenQaTutorialSeen":"lumenTutorialSeen","1")}catch(_){}
 if(levelIndex===1)markTutorialCompleted();
 configureSuccessFeedback(questPassed);
 const skyEarnedAfter=skyStarsEarned(),crossedConstellation=firstCompletion&&(()=>{let total=0;for(const cs of CONSTELLATIONS){total+=cs.count;if(skyEarnedBefore<total&&skyEarnedAfter>=total)return true}return false})();
 const checkpoint=firstCompletion&&!crossedConstellation?constellationCheckpoint(skyEarnedBefore,skyEarnedAfter):null;
 const revealDelay=0; // #1316: « Quête suivante » never waits for a star animation.
 const revealQuest=canonicalQuestForLegacy(levelIndex),revealCampaign=revealQuest?{quest:revealQuest,newlyCompleted:firstCompletion}:null;
 if(firstCompletion&&earnedThisRun>0&&!generatedQuest){document.getElementById("successOverlay").classList.remove("show");setTimeout(()=>{showSkyReveal(skyEarnedBefore,checkpoint,revealCampaign)},revealDelay)}else if(questPassed||crossedConstellation||checkpoint){document.getElementById("successOverlay").classList.remove("show");setTimeout(()=>{showSkyReveal(skyEarnedBefore,checkpoint,revealCampaign)},revealDelay)}else setTimeout(()=>showSkyReveal(skyEarnedBefore,null,revealCampaign),revealDelay);

 // #682: the shared celebration now plays inside the final victory surface.
}

// #1316: the grid announces what was actually achieved. « Constellation complète » is
// reserved for the win that solves the last missing quest of its constellation.
function solvedBoardMessage(){
 if(socialChallenge)return solvedMessageText=t('board.gridSolved');
 const quest=learningReplayActive()?null:canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 const scope=quest?canonicalConstellationQuests(quest.constellationId):[];
 const closes=scope.length>0&&!questIsCompleted(lumenProgress,quest.id)&&scope.every(q=>q.id===quest.id||questIsCompleted(lumenProgress,q.id));
 return solvedMessageText=t(closes?'board.constellationComplete':'board.questSolved');
}
function haptic(pattern){try{if("vibrate" in navigator)navigator.vibrate(pattern)}catch(_){}}
const {audioContext,tone,guardianSound,errorSound,halfSound,victorySound,starArrivalSound,constellationSound,chapterOpeningSound,chapterPopSound,chapterCompleteSound,chapterAbyssSound,updateSoundToggle,setSoundEnabled,toggle:toggleSound,enabled:soundOn}=createSound({onChange:()=>v2Shell.render(),label:enabled=>t(enabled?"app.mute":"app.unmute")});
let halfRewardShown=false,lastPlacedCount=0,rewardToastTimer=null,energyPulseTimer=null;
function updateLiveReward(q){
 const m=document.getElementById("masteryLive"),p=document.getElementById("progressLive");if(!m||!p)return;
 const eligibility=activePerformanceEligibility(),assisted=!!attemptEngine.snapshot()?.assistanceUsed,within=activeGameSeconds()<speedTargetSeconds(activeQuestOrdinal()-1),masteryVisible=eligibility.mastery&&!assisted&&within;
 // #1317: no mastery line while the player learns the gestures. Its place stays: the board never moves.
 m.style.visibility=tutorialQuestActive()?'hidden':'';
 // Never expose the hidden Sans erreur state during play: a committed mistake
 // must not change this live indicator before the result screen.
 m.textContent=!Object.values(eligibility).some(Boolean)?t("board.performanceSoon"):eligibility.mastery?t(masteryVisible?"board.masteryActive":"board.masteryRetry"):t("board.speedAvailable");m.classList.toggle("lost",eligibility.mastery&&!masteryVisible);
 p.textContent="";
}
function showRewardToast(text,{progress=false}={}){
 const t=document.getElementById("rewardToast");if(!t)return;t.textContent=text;t.classList.toggle('v2-progress',progress&&!!v2Play?.active());t.classList.add("show");v2Play?.fitProgressToast();clearTimeout(rewardToastTimer);rewardToastTimer=setTimeout(()=>t.classList.remove("show"),1900);
}
function rewardProgressPulse(q,{mutation=false}={}){
 // Rendering a restored board or opening a hint must not replay placement rewards.
 if(mutation&&!celebrated&&q>lastPlacedCount){
  guardianSound(q);
  const momentum=Math.max(1,Math.min(4,q-lastPlacedCount+Math.floor(q/Math.max(1,Math.ceil(n/3)))));
  board.style.setProperty("--lumen-energy",String(q/Math.max(1,n)));
  if(board.classList.contains("energy-pulse")){board.classList.remove("energy-pulse");void board.offsetWidth}
  board.classList.add("energy-pulse");clearTimeout(energyPulseTimer);energyPulseTimer=setTimeout(()=>board.classList.remove("energy-pulse"),700);
  if(q>1&&q<n&&momentum>=3)showRewardToast(q>=n-1?"✦ Le ciel s'aligne…":"✦ Belle avancée");
 }
 const threshold=Math.ceil(n/2);
 if(!halfRewardShown&&mutation&&!celebrated&&lastPlacedCount<threshold&&q===threshold&&q<n){halfSound();board.classList.add("board-half");showRewardToast("✦ Mi-chemin · le ciel s’éveille",{progress:true});setTimeout(()=>board.classList.remove("board-half"),780)}
 // Consuming the threshold on restore also prevents undo/repose from farming it.
 if(q>=threshold)halfRewardShown=true;
 lastPlacedCount=q;updateLiveReward(q);
}
let winStarArrival=null;
// #1316: a confirmed win shows its result at once, and the new star is born on that
// screen while « Quête suivante » is already usable. Only the sounds are played here.
// The flight is kept for a win still awaiting the server (pending), as before.
function launchWinStar(stars,{pending=false}={}){
 if(stars<=0)return;clearWinStar();victorySound();
 winStarArrival=setTimeout(()=>{winStarArrival=null;starArrivalSound()},pending?1900:900);
 if(!pending||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const x=document.createElement("div");x.className="win-flight";x.textContent=stars>1?"★ +"+stars:"★";document.body.appendChild(x);setTimeout(()=>x.remove(),2550);
}
// Leaving the result ends what is left of it: no late star or sound on the next quest.
function clearWinStar(){
 clearTimeout(winStarArrival);winStarArrival=null;
 document.querySelectorAll('.win-flight').forEach(node=>node.remove());
}
let dragCross=null,dragCrossSuppressClick=false;
function longPressGuardianAllowed(cell){
 return !!cell?.isConnected&&board.contains(cell)&&!celebrated&&!guidedPending&&!verifyPending&&
  document.getElementById('hintCard').hidden&&
  !scriptedLearningActive()&&
  attemptEngine.snapshot()?.state===ATTEMPT_STATES.RUNNING&&document.visibilityState==='visible'&&
  document.getElementById('attemptMask')?.hidden!==false&&!board.hasAttribute('aria-disabled');
}
const guardianLongPress=createLongPressGuardian({allowed:longPressGuardianAllowed,clickScope:cell=>cell.closest('.learning-board-wrap'),activate:cell=>{
 dragCross=null;
 cell.dispatchEvent(new Event('lumen-guardian-toggle'));
}});
document.addEventListener('pointerdown',e=>guardianLongPress.down(e,board.contains(e.target)?e.target.closest('.cell'):null),true);
document.addEventListener('pointermove',e=>guardianLongPress.move(e),{passive:true});
document.addEventListener('pointerup',e=>guardianLongPress.up(e));
document.addEventListener('pointercancel',()=>guardianLongPress.cancel());
document.addEventListener('visibilitychange',()=>{if(document.hidden)guardianLongPress.cancel()});
window.addEventListener('blur',()=>guardianLongPress.cancel());
document.addEventListener('click',e=>{if(guardianLongPress.consumeClick(e)){e.preventDefault();e.stopImmediatePropagation()}},true);
board.addEventListener('contextmenu',e=>{if(e.pointerType==='touch'||guardianLongPress.active())e.preventDefault()});
function dragCrossCellAt(x,y){
 const el=document.elementFromPoint(x,y)?.closest?.(".cell");
 if(!el||!board.contains(el))return null;
 return [Number(el.dataset.row),Number(el.dataset.col)];
}
function appendCellMark(cell,shown){
 if(shown!==1&&shown!==2&&shown!==3)return;
 const mark=document.createElement("span");
 mark.className=shown===2?"lumen-orb":"lumen-dim";
 const key=shown===2?"board.placed":"board.excluded";
 mark.dataset.gameLabel=key;
 mark.setAttribute("aria-label",t(key));
 cell.append(mark);
}
function paintCell(r,c){
 const d=board.querySelector('.cell[data-row="'+r+'"][data-col="'+c+'"]');if(!d)return;
 const shown=displayedCellState(r,c);
 if(d.dataset.shown===String(shown))return;
 d.dataset.shown=String(shown);
 d.replaceChildren();appendCellMark(d,shown);
 // Runs once, with the new mark itself: no class to clean up.
 if(shown===1)d.firstElementChild?.classList.add('just-marked');
 d.classList.toggle("auto-x",shown===3);
}
function paintBoardState(){
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)paintCell(r,c);
 const q=state.flat().filter(v=>v===2).length,countEl=document.getElementById("count");if(countEl)countEl.textContent=q+"/"+n;
 updateLiveReward(q);if(scriptedLearningActive())updateScriptedLearning();
}
function resolutionSnapshot(){
 const shown=[];for(let r=0;r<n;r++)for(let c=0;c<n;c++)shown.push(displayedCellState(r,c));
 return shown;
}
// Every consequence of one move restarts in a single pass: classes off, one layout, classes
// on. A quick next move keeps its own pulse: an older cleanup never cuts it short.
const pulseTurns=new WeakMap();
function pulseResolvedCells(groups){
 const pulses=groups.flatMap(([cells,cls,delay])=>cells.map(([r,c],i)=>({el:guidedCell(r,c),cls,wait:delay+i*18}))).filter(pulse=>pulse.el);
 if(!pulses.length)return;
 const turn={};
 for(const {el,cls} of pulses)el.classList.remove(cls);
 void board.offsetWidth;
 for(const {el,cls,wait} of pulses){el.style.setProperty("--resolve-delay",wait+"ms");el.classList.add(cls);pulseTurns.set(el,turn)}
 setTimeout(()=>{for(const {el,cls} of pulses)if(pulseTurns.get(el)===turn)el.classList.remove(cls)},900+Math.max(...pulses.map(pulse=>pulse.wait)));
}
function animateLogicalResolution(r,c,before){
 haptic(14);
 if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const newlyAuto=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(before[i]!==3&&displayedCellState(y,x)===3)newlyAuto.push([y,x])}
 // Show the rule consequence as a fast cascade: nearest cells react first.
 newlyAuto.sort((a,b)=>(Math.abs(a[0]-r)+Math.abs(a[1]-c))-(Math.abs(b[0]-r)+Math.abs(b[1]-c)));
 const groups=[[[[r,c]],"guardian-impact",0],[newlyAuto,"cascade-cross",70]];
 const rowDone=state[r].some(v=>v===2),colDone=state.some(row=>row[c]===2),region=puz.reg[r][c];
 if(rowDone)groups.push([Array.from({length:n},(_,x)=>[r,x]),"unit-resolved",180]);
 if(colDone)groups.push([Array.from({length:n},(_,y)=>[y,c]),"unit-resolved",240]);
 const regionCells=[];for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(puz.reg[y][x]===region)regionCells.push([y,x]);
 if(regionCells.some(([y,x])=>state[y][x]===2))groups.push([regionCells,"territory-resolved",300]);
 pulseResolvedCells(groups);
}
function markDragCross(r,c){
 const next=dragCross?.mode==='erase'?0:1;
 if(!dragCross||dragCross.visited.has(r+","+c)||state[r]?.[c]!==1-next)return;
 if(dragCross.lesson&&!learningAllows(dragCross.lesson,r,c))return;
 if(hintBlocksBoard())return;
 dragCross.visited.add(r+","+c);
 // #1338: a finger slipping from the wrong Guardian itself is still taking it back.
 const pending=attemptEngine.snapshot()?.wrongGuardianPending;
 if(pending&&pending!==dragCross.startKey)attemptEngine.commitMistake();
 state[r][c]=next;dragCross.changed=true;paintCell(r,c);
}
board.addEventListener("pointerdown",e=>{
 if(guardianLongPress.multiTouch()){dragCross=null;return}
 dragCrossSuppressClick=false;
 if(celebrated||guidedPending||verifyPending||hintBlocksBoard())return;
 if(!learningDragAllowed())return;
 const cell=e.target.closest(".cell");if(!cell)return;
 if(scriptedLearningActive()&&currentLearningStep().phase==="intro")return;
 if(scriptedLearningActive()&&!learningMarkAllowed(Number(cell.dataset.row),Number(cell.dataset.col)))return;
 if(e.pointerType==="mouse"&&e.button!==0)return;
 if(!ensureAttemptStarted()){dragCross=null;return}
 // touch-action:none prevents scrolling while preserving the native tap/click cycle.
 const lesson=scriptedLearningActive()?currentLearningStep():null;
 const startState=state[Number(cell.dataset.row)][Number(cell.dataset.col)];
 dragCross={id:e.pointerId,startKey:cell.dataset.row+','+cell.dataset.col,startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastY:e.clientY,dragging:false,changed:false,visited:new Set(),snapshot:state.map(x=>x.slice()),lesson,mode:!lesson&&startState!==0?'erase':'mark'};
},{passive:false});
function dragCellAt(x,y){const b=board.getBoundingClientRect();if(!b.width||!b.height)return null;return [Math.floor((y-b.top)/b.height*n),Math.floor((x-b.left)/b.width*n)]}
function dragLeftStartCell(e){const from=dragCellAt(dragCross.startX,dragCross.startY),to=dragCellAt(e.clientX,e.clientY);return !from||!to||from[0]!==to[0]||from[1]!==to[1]}
function moveDragCross(e){
 if(!dragCross||dragCross.id!==e.pointerId)return;
 // #994: a finger rolling a few pixels inside its own cell is still a tap (native
 // click: cross -> Guardian -> empty). Android's tap slop exceeds 8 px, so a drag
 // starts only once the pointer has also left the starting cell. No timer.
 if(!dragCross.dragging&&Math.hypot(e.clientX-dragCross.startX,e.clientY-dragCross.startY)>8&&dragLeftStartCell(e)){
   dragCross.dragging=true;dragCrossSuppressClick=true;
   try{board.setPointerCapture?.(e.pointerId)}catch{}
 }
 if(!dragCross.dragging)return;
 // Preserve the native click for a stationary tap.
 e.preventDefault();
 const from=[dragCross.lastX??dragCross.startX,dragCross.lastY??dragCross.startY],to=[e.clientX,e.clientY];
 for(const [r,c] of gridCellsAlongSegment(from,to,board.getBoundingClientRect(),n))markDragCross(r,c);
 dragCross.lastX=e.clientX;dragCross.lastY=e.clientY;
}
board.addEventListener("pointermove",moveDragCross,{passive:false});
function endDragCross(e){
 if(!dragCross||dragCross.id!==e.pointerId)return;
 if(e.type==='pointerup')moveDragCross(e);
 const wasDragging=dragCross.dragging,changed=dragCross.changed,snapshot=dragCross.snapshot;
 dragCross=null;
 if(wasDragging){
   if(changed){hist.push(snapshot);persistAttemptBoard()}
   clearHintDisplay();msg.textContent="";
   paintBoardState();updateScriptedLearning();if(scriptedLearningActive())finishManualLearningMarks();else if(levelIndex===1)showLearningTip("tools",'tipTools');setTimeout(()=>{dragCrossSuppressClick=false},0);
 }
}
board.addEventListener("pointerup",endDragCross);
board.addEventListener("pointercancel",endDragCross);

function render(){
 const perfMark=typeof performanceSampler==='undefined'?null:performanceSampler.start();
 board.dataset.size=String(n);
 board.classList.remove("scripted-board");
 board.style.gridTemplateColumns=`repeat(${n},minmax(0,1fr))`;board.style.gridTemplateRows=`repeat(${n},minmax(0,1fr))`;board.innerHTML="";
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){
  let d=document.createElement("div");
  let highlighted=(hi&&hi[0]===r&&hi[1]===c)||hiCells.some(q=>q[0]===r&&q[1]===c);
  d.className="cell"+(highlighted?" hi":"");
  if(highlighted)d.classList.add(hi&&hi[0]===r&&hi[1]===c?"hint-target":"hint-source");
  let g=puz.reg[r][c],tc=TERRITORY_COLORS[g%TERRITORY_COLORS.length];
  d.style.setProperty("--territory",tc);
  d.dataset.t=(r===0||puz.reg[r-1][c]!==g)?"1":"0";
  d.dataset.b=(r===n-1||puz.reg[r+1][c]!==g)?"1":"0";
  d.dataset.l=(c===0||puz.reg[r][c-1]!==g)?"1":"0";
  d.dataset.r=(c===n-1||puz.reg[r][c+1]!==g)?"1":"0";
  let shown=displayedCellState(r,c);
  d.dataset.shown=String(shown);
  appendCellMark(d,shown);
  if(shown===3)d.classList.add("auto-x");
  d.dataset.row=r;d.dataset.col=c;
  d.onclick=async(event)=>{if(celebrated||dragCrossSuppressClick||guidedPending||verifyPending||hintBlocksBoard())return;
 const directGuardian=event?.type==='lumen-guardian-toggle';
 if(directGuardian&&!longPressGuardianAllowed(d))return;
 let shown=displayedCellState(r,c),next=directGuardian?(state[r][c]===2?0:2):shown===3?2:(state[r][c]+1)%3,currentGuardians=state.flat().filter(v=>v===2).length;
 if(autoMarkingLessonRequired()&&document.getElementById('autoCross').checked)return;
 if(scriptedLearningActive()){
  if(learningStage==="intro")return;
  if(learningStage==="place"){if(!scriptedAllowsGuardian(r,c))return;if(state[r][c]===0){next=1}else if(state[r][c]===1){next=2}else next=0}
  else if(currentLearningStep().dragLesson)return;
  else if(learningMarkAllowed(r,c)){next=1}
  else return;
 }
 if(!ensureAttemptStarted())return;
 if(next===2&&state[r][c]!==2&&currentGuardians>=n)return;
 // Guided mode validates a Guardian only when the player commits to the next
 // action. This preserves the normal cross -> Guardian -> empty correction cycle.
 if(guidedDeferred){
  const correctingDeferred=guidedDeferred.r===r&&guidedDeferred.c===c&&state[r][c]===2&&next===0;
  if(correctingDeferred)guidedDeferred=null;
  else{
   const deferred=guidedDeferred;guidedDeferred=null;
   attemptEngine.markAssistance();
   trackAttemptEvent("guided_intervention",{action:"guardian",deferred:true});
   mistakesThisGame++;
   msg.textContent="";
   errorSound();
   showGuidedConflict(deferred.r,deferred.c,deferred.info);
   updateLiveReward(state.flat().filter(v=>v===2).length);
   return;
  }
 }
 let deferredGuidedError=null;
 if(guidedErrorsEnabled()&&next===2)deferredGuidedError=guidedConflictForAction(r,c,next);
 const actionKey=r+","+c,pending=attemptEngine.snapshot()?.wrongGuardianPending,correctingPending=pending===actionKey&&state[r][c]===2&&next===0;
 if(pending){
  if(correctingPending)attemptEngine.clearWrongGuardianPending(actionKey);
  else attemptEngine.commitMistake();
 }
 const resolutionBefore=next===2?resolutionSnapshot():null;
 hist.push(state.map(x=>x.slice()));
 if(shown===3){state[r][c]=2}else{state[r][c]=next}
 if(next===2&&puz.sol[r]!==c)attemptEngine.setWrongGuardianPending(actionKey);
 if(deferredGuidedError)guidedDeferred={r,c,info:deferredGuidedError};

 clearHintDisplay();hintStage=0;hintFocus=null;msg.textContent="";
 paintBoardState();if(next===2&&resolutionBefore)animateLogicalResolution(r,c,resolutionBefore);updateScriptedLearning();persistAttemptBoard();
 const q=state.flat().filter(v=>v===2).length;
 rewardProgressPulse(q,{mutation:true});
 if(directGuardian){
  d.classList.add('long-press-accepted');setTimeout(()=>d.classList.remove('long-press-accepted'),180);
  try{navigator.vibrate?.(12)}catch{}
 }
 if(q===n&&!scriptedLearningActive())render()
};board.appendChild(d)
 d.addEventListener('lumen-guardian-toggle',d.onclick);
 }
 if(perfMark)performanceSampler.end(perfMark,'grid_render');
 let q=state.flat().filter(v=>v===2).length;const countEl=document.getElementById("count");countEl.textContent=q+"/"+n;rewardProgressPulse(q);updateScriptedLearning();
 // A solved board edited again (e.g. victory not saved yet, reset) resumes its live clock.
 if(victoryClockFreeze&&q!==n&&!celebrated&&!pendingVictoryView)thawVictoryClock();
 if(q===n&&(!scriptedLearningActive()||learningStage==="complete")){
   // Victory must validate the placed Guardians themselves.
   // Manual/automatic exclusion marks must never make a correct completed board fail.
   const {placed,rows,cols,regs,nonTouching,conflicts}=validateGuardians();
   if(placed.length===n&&rows.size===n&&cols.size===n&&regs.size===n&&nonTouching){
     msg.textContent=solvedBoardMessage();
     freezeVictoryClock();
     celebrateSuccess();
   }else if(placed.length===n){
     // There is no explicit "Validate" action: reaching n guardians can be a
     // transient state while correcting a tap. Never turn that into a mastery
     // fault automatically.
     hi=null;hiCells=[];
     msg.textContent="Cette constellation ne fonctionne pas encore. Tu peux la corriger ou demander un indice.";
   }
 }
}

const hintCell=([row,column])=>t("hint.cell",{row:row+1,column:column+1});
const hintAxis=(axis,plural=false)=>t(axis==="col"?(plural?"hint.columns":"hint.column"):(plural?"hint.rows":"hint.row"));
let renderCurrentHint=null;

function broadClue(h){
 if(!h||!h.detail)return null;
 let d=h.detail;
 if(d.rule==="single"){
  const cells=(d.source&&d.source.length?d.source:[h.cell]).map(cell=>cell.slice());
  if(d.axis==="row")return {text:()=>t("hint.clueRow",{index:d.index+1}),cells};
  if(d.axis==="col")return {text:()=>t("hint.clueColumn",{index:d.index+1}),cells};
  if(d.axis==="region")return {text:()=>t("hint.clueTerritory"),cells};
 }
 return null;
}
function clearHintDisplay(){
 board.querySelectorAll('.hi').forEach(cell=>cell.classList.remove('hi','hint-source','hint-target'));
 hi=null;hiCells=[];hintStage=0;hintFocus=null;const card=document.getElementById("hintCard");if(card)card.hidden=true;renderCurrentHint=null;
}
function showHintMessage(title,body,{penalized=true}={}){
 learningTip=null;document.getElementById("scriptedLearn").hidden=true;
 const card=document.getElementById("hintCard"),heading=document.getElementById("hintTitle"),copy=document.getElementById("hintCopy");
 const offerMore=activeQuestOrdinal()===2&&hintUsesThisGame===1;
 renderCurrentHint=()=>{
  const text=body();
  if(!card||!heading||!copy){msg.textContent=text;return}
  heading.textContent=title();
  copy.textContent=(offerMore?text+" "+t("hint.more"):text)
   +(penalized&&v2Play?.active()?" · +"+RANKING_PENALTIES.hint+" s":"");
 };
 renderCurrentHint();
 if(!card||!heading||!copy)return;
 showAssistCard("hintCard");msg.textContent="";
}
function recordHintUse(){
 hintUsesThisGame++;
 attemptEngine.recordAssistanceUse('hint',hintUsesThisGame);
 attemptEngine.markAssistance();usedHintThisGame=true;
 trackAttemptEvent('hint_used',{hint_number:hintUsesThisGame});
}
// #828: a completed, valid constellation whose celebration was deferred (Auth
// restoring) is a victory to validate, never a hint request or a solver failure.
function guardiansCompleteAndValid(){
 try{const {placed,rows,cols,regs,nonTouching}=validateGuardians();return placed.length===n&&rows.size===n&&cols.size===n&&regs.size===n&&nonTouching}catch{return false}
}
document.getElementById("hint").onclick=()=>{
 if(celebrated||guidedPending||verifyPending||scriptedLearningActive())return;
 if(clearMindHintBlocked()){
  // No penalty, no assistance, no attempt start, no grid change: feedback line only.
  msg.textContent=t("hint.clearMindBlocked");
  return;
 }
 if(guardiansCompleteAndValid()){
  // No hint is counted: nothing remains to deduce.
  render();
  if(!celebrated&&!pendingVictoryView)showHintMessage(()=>t("hint.title"),()=>t(authSessionPending?"hint.completePending":"hint.complete"),{penalized:false});
  return;
 }
 if(!guestDailyAssistance('hint',applyHint))applyHint();
};
function applyHint(){
 if(celebrated||guidedPending||verifyPending||guardiansCompleteAndValid())return;
 if(activeQuestOrdinal()===2&&hintUsesThisGame===0)showLearningTip("hint-learning",'tipHint');
 recordHintUse();
 hi=null; hiCells=[];

 // 1. Always correct a player mistake before giving new information.
 let err=playerError();
 if(err){
  hi=err.cell; hintStage=0; hintFocus=null;
  showHintMessage(()=>t("hint.review"),err.text);
  render(); return;
 }

 // 2. Point out a missing obvious cross caused directly by a placed diamond.
 let dx=directMissingCross();
 if(dx){
  hi=[dx[0],dx[1]]; hintStage=0; hintFocus=null;
  showHintMessage(()=>t("hint.missingMark"),()=>t("hint.markTarget",{reason:dx[2]()}));
  render(); return;
 }

 // 3. Prefer the simplest valid explanation, then fall back to the strict proof engine.
 let h=simpleForcedPlacement()||proofEngine(); proofs=h.why||{};

 if(h.kind==="elim"){
  let d=h.detail, id="e:"+h.cell.join(",")+":"+(d?d.rule:"");
  if(hintFocus!==id){hintFocus=id;hintStage=1}else hintStage++;

  if(d&&d.rule==="contradiction"){
   hi=h.cell;hiCells=[];
   if(hintStage===1){
    showHintMessage(()=>t("hint.clue"),()=>t("hint.testCell",{cell:hintCell(h.cell)}));
    render();return;
   }
   if(hintStage===2){
    showHintMessage(()=>t("hint.explanation"),()=>t("hint.eliminationContradiction"));
    render();return;
   }
   showHintMessage(()=>t("hint.action"),()=>t("hint.excludeContradiction",{cell:hintCell(h.cell)}));
   render();return;
  }

  if(d&&d.rule==="group"){
   hi=h.cell;hiCells=d.source.slice();
   const groupParams=()=>{
    const list=new Intl.ListFormat(localePreference?.locale??"fr");
    const numbers=new Intl.NumberFormat(localePreference?.locale??"fr");
    return {count:d.regions.length,axis:hintAxis(d.axis),axes:hintAxis(d.axis,true),
     indices:list.format(d.indices.map(index=>numbers.format(index+1))),action:t("hint.groupAction",{cell:hintCell(h.cell)})};
   };
   if(hintStage===1){
    showHintMessage(()=>t("hint.explanation"),()=>t("hint.groupClue",groupParams()));
    render();return;
   }
   if(hintStage===2){
    showHintMessage(()=>t("hint.explanation"),()=>t("hint.groupExplain",groupParams()));
    render();return;
   }
   showHintMessage(()=>t("hint.action"),()=>t("hint.groupNext",groupParams()));
   render();return;
  }

  if(d&&d.rule==="locked"){
   hiCells=d.source.slice();
   if(hintStage===1){
    showHintMessage(()=>t("hint.clue"),()=>t("hint.lockedClue",{count:d.source.length,axis:hintAxis(d.axis)}));
    render();return;
   }
   if(hintStage===2){
    showHintMessage(()=>t("hint.explanation"),()=>t("hint.lockedExplain",{axis:hintAxis(d.axis),index:d.index+1}));
    render();return;
   }
   hiCells=d.source.concat([h.cell]);
   showHintMessage(()=>t("hint.action"),()=>t("hint.lockedNext",{cell:hintCell(h.cell),axis:hintAxis(d.axis),index:d.index+1}));
   render();return;
  }

  hi=h.cell;hiCells=[];
  if(hintFocus!==id||hintStage<=1){
   showHintMessage(()=>t("hint.clue"),()=>t("hint.eliminateClue"));
  }else{
   showHintMessage(()=>t("hint.explanation"),()=>t("hint.eliminateExplain",{reason:h.text(),cell:hintCell(h.cell)}));
  }
  render(); return;
 }

 if(h.kind==="place"){
  if(h.detail&&h.detail.rule==="contradiction-place"){
   let id="cp:"+h.cell.join(",");
   if(hintFocus!==id){hintFocus=id;hintStage=1}else hintStage++;
   hi=h.cell;hiCells=[];
   if(hintStage===1){
    showHintMessage(()=>t("hint.clue"),()=>t("hint.placementClue"));
    render();return;
   }
   if(hintStage===2){
    showHintMessage(()=>t("hint.explanation"),()=>t("hint.placementExplain"));
    render();return;
   }
   showHintMessage(()=>t("hint.action"),()=>t("hint.placeNext",{cell:hintCell(h.cell)}));
   render();return;
  }
  let id=h.cell.join(",");
  if(hintFocus!==id){hintFocus=id;hintStage=1}else hintStage++;

  // 4. First press: only direct attention.
  if(hintStage===1){
   let clue=broadClue(h);
   if(!clue){
    hintStage=0;hintFocus=null;
    showHintMessage(()=>t("hint.title"),()=>t("hint.noTeachingProof"));
    render();return;
   }
   hi=null;hiCells=clue.cells||[];
   showHintMessage(()=>t("hint.clue"),clue.text);
   render();return;
  }
  // 5. Second press: explain the logical rule, but don't say "place a diamond" yet.
  if(hintStage===2){
   hi=h.cell;hiCells=[];
   showHintMessage(()=>t("hint.explanation"),()=>t("hint.explainStep",{reason:h.text()}));
   render();return;
  }
  // 6. Third press: reveal the forced placement as last resort.
  hi=h.cell;hiCells=[];
  showHintMessage(()=>t("hint.final"),()=>t("hint.finalPlace",{cell:hintCell(h.cell)}));
  render();return;
 }

 hintStage=0;hintFocus=null;
 // #828: never expose an internal solver verdict to the player. The published
 // catalogue is audited (hint-catalogue-audit-tests.mjs); keep a bounded trace.
 recordCloudDiagnostic('hint_unavailable',{questId:String(activeQuest()?.id||'unknown').slice(0,64),placed:state.flat().filter(v=>v===2).length,size:n});
 showHintMessage(()=>t("hint.title"),()=>t("hint.unavailable"));
}

const testModel={
get n(){return n},set n(value){n=value},
get puz(){return puz},set puz(value){puz=value},
get state(){return state},set state(value){state=value},
get celebrated(){return celebrated},set celebrated(value){celebrated=value},
get lumenProgress(){return lumenProgress},set lumenProgress(value){lumenProgress=value},
get ac(){return ac},
get levelIndex(){return levelIndex},set levelIndex(value){levelIndex=value},
get replayMode(){return replayMode},set replayMode(value){replayMode=value},
get canonicalActiveQuest(){return canonicalActiveQuest},set canonicalActiveQuest(value){canonicalActiveQuest=value}
};
const runHintTests=createHintTestSuite(testModel,{getHintImplementation:()=>originalHintHandler,handleSuccessAdvance,maybeShowAutoCrossUnlock,maybeShowBadgeMilestone,saveLumenNickname,maybeOfferInstall,discoveryUrl,successAchievement,captureReferral,enableLumenPush,markLumenSeen,maybeOfferPush,board,key,simpleForcedPlacement,proofEngine,playerError,guidedConflictForAction,scriptedLearningActive,maybeShowManualCrossTip,showGuidedConflict,configureLearningMode,maybeShowAutonomy,hideSuccess,celebrateSuccess,paintCell,paintBoardState,moveDragCross,updateLiveReward,render,celebrateConstellationReveal,showSkyReveal,closeAutonomyOverlay,setupOutsideDefaults,openJourneyMap:()=>openJourneyMap,closeMapOverlay:()=>closeMapOverlay,renderMap:()=>renderMap,advanceToNextPuzzle,startReplay});
let runTestsButton=document.getElementById("runTests");
if(runTestsButton)runTestsButton.onclick=runHintTests;

const hintClose=document.getElementById("hintClose");
if(hintClose)hintClose.onclick=()=>{document.getElementById('hintCard').hidden=true;document.getElementById("hint").focus({preventScroll:true})};
// #1338: Undo can bring back a wrong Guardian already taken back: it waits again, silently,
// so playing on confirms it like the first time (#82).
function restoreWrongGuardianPending(previous){
 previous.forEach((row,r)=>row.forEach((value,c)=>{if(value===2&&state[r][c]!==2&&puz.sol[r]!==c)attemptEngine.setWrongGuardianPending(r+","+c)}));
}
document.getElementById("undo").onclick=()=>{if(celebrated||scriptedLearningActive())return;const diagnosticWasBlocked=!!(guidedPending||guidedDeferred);if(diagnosticWasBlocked)try{recordGuidedDiagnostic("guided_undo","blocked","unknown")}catch{};if(hist.length){const previous=hist.pop(),pending=attemptEngine.snapshot()?.wrongGuardianPending;if(pending){const [pr,pc]=pending.split(",").map(Number);if(previous?.[pr]?.[pc]!==2)attemptEngine.clearWrongGuardianPending(pending)}restoreWrongGuardianPending(previous);state=previous;clearGuidedConflict();clearHintDisplay();hintStage=0;hintFocus=null;msg.textContent="";render();persistAttemptBoard()}if(diagnosticWasBlocked)try{recordGuidedDiagnostic(guidedPending||guidedDeferred?"guided_input_blocked":"guided_input_released","blocked",guidedPending||guidedDeferred?"blocked":"ready")}catch{}};
const ac=document.getElementById("autoCross");
ac.checked=false;ac.onchange=()=>{ac.checked=false};
function advanceToNextPuzzle({invited=false}={}){
 const locallyNavigable=navigationProgress();
 const played=activeQuest();
 // #1365: the invitation of a first Q6 success or of a finished constellation comes
 // between two quests; « Continuer à jouer » (or closing the account screen) goes on.
 if(!invited&&questIsCompleted(locallyNavigable,played.id)&&maybeInviteAfterVictory(()=>advanceToNextPuzzle({invited:true}))){hideSuccess();return}
 if(canonicalActiveQuest){
  if(!questIsCompleted(locallyNavigable,canonicalActiveQuest.id))return;
  const next=canonicalQuestByOrdinal(canonicalActiveQuest.ordinal+1);
  if(next?.legacyIndex===null&&canonicalQuestAvailable(next)){hideSuccess();startCanonicalQuest(next);return}
  canonicalActiveQuest=null;hideSuccess();
  if(next&&next.legacyIndex!==null&&questIsAccessible(next.legacyIndex)){
   launchUnsolvedQuest(next,()=>{
    levelIndex=next.legacyIndex;replayMode=!!locallyNavigable.solved[levelIndex];
    for(const id of ["undo","hint","autoCross"])document.getElementById(id).disabled=false;
    loadPuzzle();refreshJourney();
   });
   return;
  }
  openJourneyMap();return;
 }
 const canonicalPrevious=canonicalQuestForLegacy(levelIndex);
 const canonicalFollowing=canonicalPrevious&&canonicalQuestByOrdinal(canonicalPrevious.ordinal+1);
 if(locallyNavigable.solved[levelIndex]&&canonicalFollowing?.legacyIndex===null&&!historicalContinuationAllowed(levelIndex+1)){
  if(canonicalQuestAvailable(canonicalFollowing)){hideSuccess();startCanonicalQuest(canonicalFollowing);return}
  // Do not skip an inserted quest just because the legacy numeric index continues.
  hideSuccess();openJourneyMap();return;
 }
 if(!locallyNavigable.solved[levelIndex])return;
 // Canonical order, not consecutive legacy storage IDs, controls unlocking.
 if(canonicalFollowing&&canonicalFollowing.legacyIndex!==null&&canonicalFollowing.legacyIndex!==levelIndex+1){hideSuccess();openJourneyMap();return}
 // "Quête suivante" is relative to the quest just played, including replays.
 // sequentialSolvedCount remains the highest unlocked campaign position.
 const next=levelIndex+1;
 replayMode=false;
 if(next>=currentQuestLimit())return;
 if(!questIsAccessible(next)){hideSuccess();openJourneyMap();skyNavigation.showLocked(packForLegacyQuest(next));return}
 document.getElementById("undo").disabled=false;document.getElementById("hint").disabled=false;document.getElementById("autoCross").disabled=false;
 hideSuccess();
 launchUnsolvedQuest(canonicalQuestForLegacy(next),()=>{
  if(next<currentQuestLimit())levelIndex=next;
  loadPuzzle();usedHintThisGame=false;refreshJourney();
 });
}
document.getElementById("successRetry").onclick=()=>{
 if(pendingVictoryView){void retryPendingVictoryInPlace();return}
 attemptEngine.clear();replayMode=true;
 hideSuccess();
 document.getElementById("undo").disabled=false;
 document.getElementById("hint").disabled=false;
 document.getElementById("autoCross").disabled=false;
 loadPuzzle(null,inBadgeJourney());usedHintThisGame=false;refreshJourney();
};
document.getElementById("successSky").onclick=()=>{
 const played=activeQuest(),targetConstellationId=played.constellationId;
 const targetLegacyIndex=played.legacyIndex??CONTENT_CONSTELLATIONS.find(c=>c.id===targetConstellationId)?.questStart??levelIndex;
 hideSuccess();
 const sky=()=>openJourneyMap(true,{detail:true,advanceOnClose:!inBadgeJourney(),questIndex:targetLegacyIndex,constellationId:targetConstellationId});
 if(maybeInviteAfterVictory(sky))return;
 sky();
};
function updateLearningSuccessCTA(){
 const b=document.getElementById("successNew");if(!b)return;
 b.textContent=t('board.nextQuest');
}

// #1238: Mon ciel V2 and the badge journey use the same filter.
function badgeFilterActive(){return v2Shell.active()&&!!v2Sky?.missingOnly()}
function inBadgeJourney(){
 return !!badgeJourney&&!socialChallenge&&!learningReplayActive()&&badgeJourney.questId===activeQuest()?.id&&badgeFilterActive();
}
function nextBadgeJourneyQuest(){
 return nextIncompleteBadgeQuest(canonicalQuestList(),activeQuest(),lumenProgress,celestialQuestAvailable);
}
function launchBadgeJourneyQuest(quest){
 if(!celestialQuestAvailable(quest))return;
 if(quest.legacyIndex===null){startCanonicalQuest(quest,{filtered:true});return}
 if(questIsCompleted(lumenProgress,quest.id)){startReplay(quest.legacyIndex,true);return}
 startCelestialQuest(quest,true);
}
function handleSuccessAdvance(){
 syncPresentation.celebration(false);
 if(inBadgeJourney()){
  const next=nextBadgeJourneyQuest();
  hideSuccess();
  if(next){launchBadgeJourneyQuest(next);return}
  openJourneyMap(true,{detail:true,constellationId:activeQuest().constellationId});
  return;
 }
 if(pendingVictoryView){
  const current=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex),next=current&&canonicalQuestByOrdinal(current.ordinal+1);
  if(next&&(next.legacyIndex===null?canonicalQuestAvailable(next):questIsAccessible(next.legacyIndex))){
   attemptEngine.complete();pendingVictoryView=null;hideSuccess();
   if(next.legacyIndex===null){startCanonicalQuest(next);return}
   launchUnsolvedQuest(next,()=>{
    canonicalActiveQuest=null;levelIndex=next.legacyIndex;replayMode=false;
    for(const id of ['undo','hint','autoCross'])document.getElementById(id).disabled=false;
    loadPuzzle();refreshJourney();
   });
   canonicalRecovery.schedule();return;
  }
  hideSuccess();openJourneyMap();return;
 }
 if(learningReplayActive()){
  hideSuccess();
  if(levelIndex===0){levelIndex=1;loadPuzzle()}else finishLearningReplay();
  return;
 }
 advanceToNextPuzzle();
}
// The tabs close a confirmed result: Jouer never comes back to a solved grid alone, where no
// control works any more. It goes on exactly like « Quête suivante ».
function leaveSolvedBoard(){
 if(!celebrated||pendingVictoryView||socialChallenge||questReview||learningReplayActive())return;
 if(['skyReveal','mapModal','endgameOverlay'].some(id=>isV2Visible(document.getElementById(id))))return;
 handleSuccessAdvance();
}
document.getElementById("successNew").onclick=handleSuccessAdvance;
const attemptMask=document.getElementById("attemptMask");
if(attemptMask)attemptMask.onclick=()=>{const a=attemptEngine.snapshot();if(a?.state===ATTEMPT_STATES.PAUSED)resumeGameClock();else if(a?.state===ATTEMPT_STATES.READY){const start=()=>{if(ensureAttemptStarted())attemptMask.hidden=true};if(readyBoardNeedsWarning())showReplayCooldown(activeQuest(),start);else start()}};
const attemptPause=document.getElementById("attemptPause");
if(attemptPause)attemptPause.onclick=()=>{const a=attemptEngine.snapshot();if(a?.state===ATTEMPT_STATES.RUNNING)pauseGameClock();else if(a?.state===ATTEMPT_STATES.PAUSED)resumeGameClock()};
const attemptAbandon=document.getElementById("attemptAbandon");
// #908: explicit confirmation; cancelling leaves the attempt untouched.
function liveAbandonableAttempt(){const a=attemptEngine.snapshot();return a&&[ATTEMPT_STATES.RUNNING,ATTEMPT_STATES.PAUSED].includes(a.state)?a:null}
let abandonDialog=null;
function openAbandonConfirm(){
 const a=liveAbandonableAttempt(),dialog=document.getElementById('abandonConfirm');if(!a||!dialog)return;
 const model=abandonConfirmModel({mode:attemptMode(),daily:!!socialChallenge?.daily,qualifying:a.qualifying,startedAt:a.startedAt,cooldownMs:socialChallenge?0:questCooldownRemaining(activeQuest())},t);
 // #921: shared Lumen dialog (focus, Escape, backdrop and Back cancel); same copy and rule.
 abandonDialog??=createLumenDialog(dialog);
 abandonDialog.open({title:model.title,copy:model.copy,confirm:model.confirm,cancel:model.cancel,tone:'danger',returnFocus:attemptAbandon,onConfirm:()=>void confirmAbandon(a.attemptId)});
}
async function confirmAbandon(expected){
 const a=liveAbandonableAttempt();if(!a||a.attemptId!==expected)return;
 trackAttemptEvent("attempt_abandoned",{reason:"explicit"});attemptEngine.abandon();
 if(socialChallenge){trackAttemptEvent("challenge_abandoned",{reason:"explicit"});await finishSocialChallenge("abandoned");return}
 // Campaign and replay: no resumable abandoned attempt, then Mon Ciel on its constellation.
 const quest=activeQuest();if(quest)abandonedWindow=questWindowKey(quest);attemptEngine.clear();init();
 openJourneyMap(false,{constellationId:quest?.constellationId??null});
}
if(attemptAbandon)attemptAbandon.onclick=openAbandonConfirm;


const celestialCelebration=createCelestialCelebration(document);
const victoryPresentation=createVictoryPresentation(document.getElementById('skyReveal'));
// #682: one shared, graded celebration for every quest and replay.
const victoryCelebration=createCelebration(document.querySelector('#skyReveal .sky-reveal-card')||document.getElementById('skyReveal'));
let victoryFacts=null;
function renderVictoryRewards(slots){
 const el=document.getElementById('skyRevealRewards');if(!el)return;
 const legacy={star:'star',autonomy:'autonomy',speed:'speed',noError:'no-error',mastery:'mastery'};
 el.className='sky-reveal-rewards victory-rewards';
 el.replaceChildren(...slots.map((slot,i)=>{
  const item=document.createElement('span');
  // Earned slots keep the historical success-reward classes; missing ones stay neutral.
  item.className='victory-reward victory-reward-'+slot.state+(['missing','pending'].includes(slot.state)?'':' success-reward '+legacy[slot.key]+(slot.state==='owned'?' previously-earned':''));
  item.dataset.reward=slot.key;item.setAttribute('role','listitem');item.style.setProperty('--reward-delay',(220+i*160)+'ms');
  const icon=document.createElement('span');icon.className='victory-reward-icon';icon.setAttribute('aria-hidden','true');icon.textContent=slot.icon;
  const label=document.createElement('span');label.className='victory-reward-label';label.textContent=slot.label;
  const state=document.createElement('span');state.className='visually-hidden';state.textContent=t(slot.state==='new'?'results.statusNew':slot.state==='owned'?'results.statusOwned':slot.state==='pending'?'results.statusPending':'results.statusMissing');
  item.append(icon,label,state);return item;
 }));
}
// #1318: one line under the rewards says what this attempt met of the mastery
// conditions; its detail opens in the rules dialog. A review and a preview have no
// evaluated attempt: no line (the conditions stay one tap away in Mon ciel). A victory
// still awaiting the server keeps the place of the line, empty, so that nothing moves
// when the confirmation brings it.
function renderVictoryAttempt(state){
 const el=document.getElementById('skyRevealAttempt');if(!el)return;
 const summary=state&&!state.pending&&state.run?masteryAttemptSummary({run:state.run,qualifying:state.qualifying,prior:state.prior,cooldownMs:state.cooldownMs}):null;
 if(!summary){
  const reserved=!!state?.pending;
  el.hidden=!reserved;el.disabled=reserved;el.replaceChildren();el.removeAttribute('aria-label');el.onclick=null;
  if(reserved){el.dataset.state='pending';el.setAttribute('aria-hidden','true')}else{delete el.dataset.state;el.removeAttribute('aria-hidden')}
  return;
 }
 el.hidden=false;el.disabled=false;el.removeAttribute('aria-hidden');el.dataset.state=!summary.admissible?'not-admissible':summary.mastered?'mastered':summary.kept?'kept':'missing';
 const text=document.createElement('span');text.className='victory-attempt-text';text.textContent=masteryAttemptLine(summary,t);
 const more=document.createElement('span');more.className='victory-attempt-more';more.setAttribute('aria-hidden','true');more.textContent='ⓘ';
 el.replaceChildren(text,more);
 el.setAttribute('aria-label',text.textContent+' — '+t('mastery.rulesLink'));
 el.onclick=()=>openBadgeRules(el,summary);
}
function renderVictoryRank(update){
 const tile=document.getElementById('skyRevealRank');
 if(!tile||!victoryFacts||tile.hidden||document.getElementById('skyReveal')?.hidden)return;
 if(update?.quest?.id&&victoryFacts.questId&&update.quest.id!==victoryFacts.questId)return;
 if(update?.state!=='ready'){tile.className='victory-rank victory-rank-pending';tile.textContent=t(update?.state==='offline'?'ranking.shortOffline':'ranking.shortLoading');return}
 const data=update.data||{},summary=rankSummary({state:'ready',top:data.top??data.rows??[],personal:data.personal??data.rows?.find(r=>r.mine)??null},t);
 tile.className='victory-rank'+(summary.rank&&summary.rank.position<=3?' victory-rank-podium victory-rank-'+summary.rank.position:'');
 tile.replaceChildren();
 const strong=document.createElement('strong');strong.textContent=summary.label||t('ranking.notRanked');tile.append(strong);
 if(summary.lead){const lead=document.createElement('small');lead.textContent=summary.lead;tile.append(lead)}
 if(summary.rank&&!victoryFacts.review)victoryCelebration.amplify(celebrationLevel({...victoryFacts,rank:summary.rank}).level);
}
let celestialPending=null;
// #729: Google Play Billing exists only inside the Play app (TWA). The server verifies
// every token (Edge Function lumen-play-purchase) and records it (#728); the client
// never grants and never announces a purchase the server did not confirm.
let playBilling=null,playPriceLabels={};
const playPriceLoader=createPlayPriceLoader({win:window,playApp:isPlayDistributedApp(window),probeBinding:true,
 ids:[...CONTENT_PACKS.filter(p=>p.access==='locked').map(p=>p.id),SKY_PRODUCT_ID],optionalIds:[...SKY_UPGRADE_PRODUCT_IDS,PREMIUM_PRODUCT_ID],
 onChange:state=>{
  playBilling=state.status==='loading'?null:state.service;
  playPriceLabels=state.prices;
  if(state.playApp&&state.status!=='loading'){
   console.info('[Lumen Play billing]',{reason:'checkout_readiness',salesEnabled:PLAY_CHECKOUT_AVAILABLE,testCheckout:!PLAY_CHECKOUT_AVAILABLE&&playCheckoutOpen({released:PLAY_CHECKOUT_AVAILABLE,capabilities:lumenCapabilities}),
    serviceAvailable:!!state.service,supportsBinding:state.supportsBinding,paymentSupported:state.paymentSupported,pricedProducts:Object.keys(state.prices).length});
   if(playBoundCheckoutAvailable())void preparePlayPurchaseAccount();
  }
  refreshAdventureOffer?.();
 },
 onDiagnostic:event=>{if(isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp)console.info('[Lumen Play billing]',event)}
});
function playBoundCheckoutAvailable(){
 const {supportsBinding,paymentSupported}=playPriceLoader.snapshot();
 // #833: public release switch, or the owner-granted licence-test capability of this account.
 return playCheckoutOpen({released:PLAY_CHECKOUT_AVAILABLE,capabilities:lumenCapabilities})&&supportsBinding&&paymentSupported;
}
let playBillingReady=playPriceLoader.load();
async function playVerify(productId,purchaseToken,client,owner){
 const current=()=>lumenSupabase===client&&lumenUser?.id===owner;
 if(!client||!owner||!current())return {status:'error',reason:'session'};
 let data;
 try{({data}=await client.auth.getSession())}catch{return {status:'error',reason:'session'}}
 if(!current()||data?.session?.user?.id!==owner)return {status:'error',reason:'session'};
 return verifyPlayPurchase({endpoint:LUMEN_SUPABASE_URL+'/functions/v1/lumen-play-purchase',apiKey:LUMEN_SUPABASE_KEY,accessToken:data.session.access_token,productId,purchaseToken});
}
// Register before Payment Request so a push arriving before the browser result
// can find the player, and so the payment sheet keeps the original user gesture.
let playPurchaseAccount=null;
async function preparePlayPurchaseAccount(){
 const owner=lumenUser?.id,client=lumenSupabase;
 if(!playBoundCheckoutAvailable()||!owner||!client||qaActive)return;
 if(playPurchaseAccount?.owner===owner&&playPurchaseAccount.client===client)return;
 const account={owner,client,binding:null};
 playPurchaseAccount=account;
 try{
  const {data,error}=await client.rpc('lumen_prepare_play_purchase',{p_expected_user_id:owner});
  if(!error&&playPurchaseAccount===account&&lumenUser?.id===owner&&lumenSupabase===client
    &&typeof data==='string'&&/^[0-9a-f]{64}$/.test(data))account.binding=data;
 }catch{/* The checkout stays unavailable until preparation succeeds. */}
 finally{
  if(!account.binding&&playPurchaseAccount===account){
   playPurchaseAccount=null;
   if(lumenUser?.id===owner&&lumenSupabase===client)console.info('[Lumen Play billing]',{reason:'account_binding_unavailable'});
  }
 }
}
async function purchaseAdventure(productId,{setStatus,setBusy,waiver}){
 if(!lumenUser||qaActive)return;
 // #732: never open a payment (Play or Stripe) without the express immediate-access request and waiver.
 if(!waiver?.accepted)return;
 if(!playBilling&&stripeAvailable())return purchaseWithStripe(productId,{setStatus,setBusy,waiver});
 if(!playBoundCheckoutAvailable())return;
 if(modulePauses.isPaused('purchases')){setStatus(t('store.paymentSoon'));return}
 if(!playBilling||!playPriceLabels[productId]){setStatus('Prix Google Play indisponible. Réessaie depuis l’offre.');return}
 const owner=lumenUser.id,client=lumenSupabase,account=playPurchaseAccount;
 if(!account?.binding||account.owner!==owner||account.client!==client){
  setStatus('Google Play prépare le paiement pour ton compte. Réessaie dans un instant.');
  void preparePlayPurchaseAccount();
  return;
 }
 setBusy(true);
 // #864: Google Play owns non-consumables per Google account. If this SKU is already
 // held, verify that purchase for the signed-in Lumen account instead of opening a sheet
 // that Google refuses (ITEM_ALREADY_OWNED). An unreadable list lets Play decide.
 const sku=toPlayProductId(productId);
 const before=await findOwnedPlayPurchase(playBilling,sku);
 if(lumenUser?.id!==owner||lumenSupabase!==client)return;
 if(before.status==='owned'){await settleOwnedPlayPurchase(productId,before.purchase,{setStatus,owner,client});setBusy(false);return}
 setStatus('Ouverture du paiement Google Play…');
 journal().checkoutStart({product:productId,channel:'play'});
 const result=await buyWithPlay({productId:sku,obfuscatedAccountId:account.binding,verify:(sku,token)=>{
  setStatus('Vérification de l’achat Google Play…');
  return playVerify(sku,token,client,owner);
 }});
 if(lumenUser?.id!==owner||lumenSupabase!==client)return;
 if(result.status==='cancelled'||result.reason==='payment_unsupported'){
  // The sheet may have closed on ITEM_ALREADY_OWNED (stale Play cache, other device).
  const after=await findOwnedPlayPurchase(playBilling,sku);
  if(lumenUser?.id!==owner||lumenSupabase!==client)return;
  if(after.status==='owned'){await settleOwnedPlayPurchase(productId,after.purchase,{setStatus,owner,client});setBusy(false);return}
 }
 // #1044: cancel/error of the sheet; the confirmed purchase comes from the server registry.
 if(result.status==='cancelled')journal().checkoutCancel({product:productId,channel:'play'});
 else if(result.status==='error')journal().checkoutError({product:productId,channel:'play'});
 if(result.status==='paid')await confirmPlayPurchase(productId,{setStatus,owner,client});
 else if(result.status==='pending'){setStatus('Google Play traite ton paiement. Tes droits seront actualisés après confirmation.');void maybeRestorePlayPurchases()}
 else if(result.status==='cancelled')setStatus('');
 else if(result.reason==='payment_unsupported'){console.info('[Lumen Play billing]',{reason:'payment_unsupported'});setStatus('Le paiement Google Play est indisponible sur cet appareil.');}
 else if(result.status==='owned_elsewhere'||result.status==='account_unverified')setStatus(playOwnershipMessage(result.status,playProductTitle(productId),t));
 else if(result.status==='offer_not_eligible'){setStatus(playOwnershipMessage(result.status,undefined,t));void refreshAdventureOffer?.('mastery')} // #865: Google refunds it
 else if(result.status==='not_paid'){setStatus(t(result.reason==='invalid_purchase'?'store.playVerifyFailed':'store.playCancelled'));void maybeRestorePlayPurchases()}
 else {setStatus(t('store.playVerifyFailed'));void maybeRestorePlayPurchases()}
 setBusy(false);
}
function playProductTitle(productId){
 if(productId===PREMIUM_PRODUCT_ID)return t('premium.productTitle');
 if(isMainSkyProduct(productId))return 'Tout le vrai ciel';
 return adventureDisplayName(CONTENT_PACKS.find(pack=>pack.id===productId),t)||'';
}
function playProductFromSku(sku){return typeof sku==='string'?sku.replaceAll('_','-'):''}
// Rights are announced only after the server confirmed and the entitlements were reread.
function playEntitlementsConfirmed(productId){
 const expected=isMainSkyProduct(productId)
  ?CONTENT_PACKS.filter(pack=>pack.skyId==='real-sky'&&pack.access==='locked').map(pack=>pack.id)
  :[productId];
 return lumenEntitlementsState==='ready'&&expected.every(id=>lumenEntitlements.some(row=>row.entitlement===id));
}
async function confirmPlayPurchase(productId,{setStatus,owner,client}){
 await loadEntitlements();
 if(lumenUser?.id!==owner||lumenSupabase!==client)return;
 if(playEntitlementsConfirmed(productId)){setStatus(t('store.playConfirmed'));skyNavigation.render();thankForPurchase(productId)}
 else {setStatus(t('store.playRightsMissing'));void maybeRestorePlayPurchases()}
}
// #864: a purchase already held by Google Play is verified for this Lumen account only.
// The server refuses a token bound to another account; nothing is ever transferred.
async function settleOwnedPlayPurchase(productId,purchase,{setStatus,owner,client}){
 setStatus(t('store.playAlreadyChecking'));
 const result=await playVerify(purchase.itemId,purchase.purchaseToken,client,owner);
 // Non-sensitive diagnostic: product and server state only, never a token or an account.
 console.info('[Lumen Play billing]',{reason:'already_owned',productId,status:result.status});
 if(lumenUser?.id!==owner||lumenSupabase!==client)return;
 if(result.status==='paid'){await confirmPlayPurchase(productId,{setStatus,owner,client});return}
 setStatus(result.status==='not_paid'&&!result.revoked?t(result.reason==='invalid_purchase'?'store.playVerifyFailed':'store.playCancelled'):playOwnershipMessage(result.status,playProductTitle(productId),t));
}
// Play recovery is independent of the price loader and never opens Payment Request.
let playRestoreInFlight=null;
function restorePlayForCurrentAccount(){
 const owner=lumenUser?.id,client=lumenSupabase;
 if(!owner||!client||qaActive)return Promise.resolve(null);
 if(playRestoreInFlight?.owner===owner&&playRestoreInFlight.client===client)return playRestoreInFlight.promise;
 const current=()=>lumenUser?.id===owner&&lumenSupabase===client;
 const operation={owner,client};
 operation.promise=(async()=>{
  const service=await getPlayPurchaseService(window);
  if(!current())return null;
  if(!service)return {results:[],unavailable:true};
  const results=await restorePlayPurchases({service,reportListFailure:true,verify:(sku,token)=>playVerify(sku,token,client,owner)});
  if(!current())return null;
  if(results.some(r=>r.status==='paid'||r.revoked)){
   await loadEntitlements();
   if(!current())return null;
   if(lumenEntitlementsState!=='ready'||results.some(r=>r.status==='paid'&&!playEntitlementsConfirmed(playProductFromSku(r.itemId)))){
    return {results,rightsUnavailable:true};
   }
   skyNavigation.render();
  }
  return {results};
 })().finally(()=>{if(playRestoreInFlight===operation)playRestoreInFlight=null});
 playRestoreInFlight=operation;
 return operation.promise;
}
function playRestoreMessage(outcome,{manual=false,focus=null}={}){
 if(!outcome)return '';
 const {results,unavailable,rightsUnavailable}=outcome;
 const paid=results.some(r=>r.status==='paid');
 // Only a confirmed receipt for this account can create an unsolicited notice.
 if(!manual)return paid&&rightsUnavailable?t('store.playRightsMissing'):'';
 if(rightsUnavailable&&paid)return t('store.playRightsRetry');
 if(unavailable||rightsUnavailable||results.some(r=>r.status==='error'))return t('store.playVerifyFailed');
 if(paid)return t(results.some(r=>r.status==='paid'&&!r.acknowledged)?'store.playAcknowledgementPending':'store.playRestored');
 if(results.some(r=>r.status==='pending'))return t('store.playPending');
 const summary=playOwnershipSummary(results,sku=>playProductTitle(playProductFromSku(sku)),{focus,t,locale:localePreference?.locale??'fr'});
 if(summary)return summary;
 if(results.some(r=>r.status==='offer_not_eligible'))return playOwnershipMessage('offer_not_eligible',undefined,t);
 if(results.some(r=>r.revoked))return t('store.playRevoked');
 return t(results.length?'store.playNoConfirmedPurchases':'store.playNoPurchases');
}

let playRestoreDiagnostic=null;
function reportPlayRestore(outcome,owner,client){
 if(!outcome)return;
 const states=new Set(outcome.results.filter(r=>r.status!=='paid'||!r.acknowledged).map(r=>{
  if(r.revoked)return 'revoked';
  if(r.status==='not_paid'&&r.reason==='invalid_purchase')return 'invalid_purchase';
  if(r.status==='error')return ['network','list','session','invalid_inventory_item'].includes(r.reason)?r.reason:'verify';
  return r.status==='paid'?'acknowledgement_pending':r.status;
 }));
 if(outcome.rightsUnavailable)states.add('entitlements');
 if(outcome.unavailable&&(isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp))states.add('service_unavailable');
 const reason=[...states].sort().join(',');
 if(playRestoreDiagnostic?.owner===owner&&playRestoreDiagnostic.client===client&&playRestoreDiagnostic.reason===reason)return;
 playRestoreDiagnostic={owner,client,reason};
 if(reason)recordCloudDiagnostic('play_restore_check',{reason});
}
let playRecoveryTimer=null;
async function maybeRestorePlayPurchases(attempt=0){
 clearTimeout(playRecoveryTimer);
 if(!lumenUser||qaActive||!cloudProfileReady)return;
 const owner=lumenUser.id,client=lumenSupabase;
 const outcome=await restorePlayForCurrentAccount();
 if(lumenUser?.id!==owner||lumenSupabase!==client)return;
 reportPlayRestore(outcome,owner,client);
 const message=playRestoreMessage(outcome);
 const unresolved=outcome&&(outcome.unavailable||outcome.rightsUnavailable||
   outcome.results.some(result=>result.status==='pending'||result.status==='error'));
 if(message||(outcome&&!unresolved))showPurchaseStatus(message,owner,'play-restore');
 if(attempt<3&&unresolved&&!outcome.unavailable){
  clearTimeout(playRecoveryTimer);
  playRecoveryTimer=setTimeout(()=>{
   if(lumenUser?.id===owner&&lumenSupabase===client)void maybeRestorePlayPurchases(attempt+1);
  },15000*(attempt+1));
 }
}
// #723: once per launch, silently move old account-switch copies (and identical
// duplicates) to the verified IndexedDB archive, with the read-back rule of
// « Libérer l’espace ». Retried twice if the session changes during the run.
let switchCopiesTries=0;
async function autoArchiveAccountSwitchCopies(){
 if(qaActive||switchCopiesTries>=3)return;
 if(authSessionPending){setTimeout(()=>void autoArchiveAccountSwitchCopies(),30000);return}
 switchCopiesTries++;
 const user=lumenUser,client=lumenSupabase;
 const result=await archiveRecoveryBackups(localStorage,{families:['AccountSwitch','AccountSwitchAttempt'],
  sessionValid:()=>lumenUser===user&&lumenSupabase===client&&!authSessionPending}).catch(()=>({interrupted:true}));
 if(result.interrupted)setTimeout(()=>void autoArchiveAccountSwitchCopies(),60000);
}
setTimeout(()=>void autoArchiveAccountSwitchCopies(),15000);
// #962: every backup family once the local copies exceed 1 MiB (same verified archive
// policy; nothing is purged, pending work is never touched).
let backupMaintenanceTries=0;
async function autoMaintainRecoveryBackups(){
 if(qaActive||backupMaintenanceTries>=3)return;
 if(authSessionPending){setTimeout(()=>void autoMaintainRecoveryBackups(),30000);return}
 backupMaintenanceTries++;
 const user=lumenUser,client=lumenSupabase;
 const result=await maintainRecoveryBackups(localStorage,{sessionValid:()=>lumenUser===user&&lumenSupabase===client&&!authSessionPending}).catch(()=>({interrupted:true}));
 if(result.ran)recordCloudDiagnostic('local_backups_maintained',{archived:result.archived,batches:result.batches,failed:!!result.failed,interrupted:!!result.interrupted});
 if(result.interrupted)setTimeout(()=>void autoMaintainRecoveryBackups(),60000);
}
setTimeout(()=>void autoMaintainRecoveryBackups(),20000);
// #730: Stripe Checkout on the web/PWA only, never in the Play app. TEST phase: only
// accounts holding the server capability « stripe_test_checkout ». The server reads every
// payment back from Stripe and records it (#728); a Stripe return URL never grants.
// Server-decided web payment channel for the signed-in account ('live' | 'test' | 'off').
// #1240: a visitor (owner null) is told whether web sales are open, so that the offer
// asks for an account instead of saying the payment is unavailable.
let paymentChannel={owner:null,channel:'off'},visitorChannelRequest=null;
async function refreshPaymentChannel(){
 const client=lumenSupabase,owner=lumenUser?.id??null;
 if(!client||qaActive){paymentChannel={owner:null,channel:'off'};return}
 let channel='off';
 try{const {data,error}=await client.rpc('lumen_payment_channel');if(!error&&['live','test','off'].includes(data))channel=data}catch(_){}
 if((lumenUser?.id??null)===owner)paymentChannel={owner,channel};
}
function refreshVisitorPaymentChannel(){
 if(lumenUser||qaActive||!lumenSupabase||authSessionPending)return;
 if(paymentChannel.owner!==null)visitorChannelRequest=null;
 visitorChannelRequest??=refreshPaymentChannel().then(()=>{if(!lumenUser)refreshAdventureOffer?.('channel')});
}
function visitorPurchaseAvailable(){
 if(modulePauses.isPaused('purchases'))return false;
 return stripeAccountRequired({channel:paymentChannel.owner===null&&!lumenUser?paymentChannel.channel:'off',playApp:isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp,playBilling,qaActive,signedIn:!!lumenUser});
}
// #1240: a purchase started before having an account resumes once the account is ready
// (same tab), with the progress the account kept (#876).
const RESUME_PREMIUM_KEY='lumenResumePremiumOfferV1';
function resumePremiumAfterAccount(){
 let pending=null;try{pending=sessionStorage.getItem(RESUME_PREMIUM_KEY);sessionStorage.removeItem(RESUME_PREMIUM_KEY)}catch{}
 if(pending&&lumenUser&&!qaActive&&!commerce.state.premium)openPremiumOffer('other');
}
function stripeAvailable(){return stripeCheckoutAvailable({channel:paymentChannel.owner===(lumenUser?.id??null)?paymentChannel.channel:'off',capabilities:lumenCapabilities,playApp:isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp,playBilling,qaActive,signedIn:!!lumenUser})}
async function stripeTransport(){
 const client=lumenSupabase,owner=lumenUser?.id;if(!client||!owner)return null;
 const {data}=await client.auth.getSession();
 if(data?.session?.user?.id!==owner)return null;
 return {endpoint:LUMEN_SUPABASE_URL+'/functions/v1/lumen-stripe-checkout',apiKey:LUMEN_SUPABASE_KEY,accessToken:data.session.access_token};
}
function showPurchaseStatus(text,owner,source=''){
 const el=document.getElementById('purchaseStatus');if(!el)return;
 // #863: a source may only clear its own notice (an automatic success never hides an error).
 if(source&&!el.hidden&&el.dataset.purchaseSource!==source&&(!text||source==='play-restore'))return;
 if(el.textContent===(text||'')&&el.hidden===!text&&el.dataset.purchaseOwner===owner&&el.dataset.purchaseSource===(source||undefined))return;
 if(source)el.dataset.purchaseSource=source;else delete el.dataset.purchaseSource;
 if(owner)el.dataset.purchaseOwner=owner;else delete el.dataset.purchaseOwner;
 el.textContent=text||'';el.hidden=!text;
}
async function purchaseWithStripe(productId,{setStatus,setBusy,waiver}){
 // #1458: no new payment during a pause; confirmations and restorations are not concerned.
 if(modulePauses.isPaused('purchases')){setStatus(t('store.paymentSoon'));return}
 // #732: never open a payment without the express immediate-access request and waiver.
 if(!lumenUser||qaActive||!waiver?.accepted)return;
 const owner=lumenUser.id;setBusy(true);setStatus(stripeMessage('redirecting'));
 // #1044: the journal is sent before the page leaves for Stripe (never a payment proof).
 journal().checkoutStart({product:productId,channel:'web'});await journal().flush();
 const transport=await stripeTransport();
 const result=transport?await startStripeCheckout({...transport,productId,waiver,locale:contentLocale(),navigate:url=>location.assign(url)}):{status:'session'};
 if(lumenUser?.id!==owner)return;
 if(result.status==='redirecting')return; // the page leaves for Stripe; the buttons stay busy
 journal().checkoutError({product:productId,channel:'web'});
 setStatus(stripeMessage(result.status));setBusy(false);
}
async function maybeRestoreStripePurchases(){
 if(!lumenUser||qaActive||!cloudProfileReady||!stripeAvailable())return;
 const owner=lumenUser.id,transport=await stripeTransport();if(!transport||lumenUser?.id!==owner)return;
 const results=await restoreStripePurchases(transport);
 if(lumenUser?.id===owner&&results.some(r=>r.status==='paid')){await loadEntitlements();if(lumenUser?.id===owner)skyNavigation.render()}
}
// Thank-you screen, only after a server-confirmed purchase and reloaded rights.
function thankForPurchase(productId){
 if(qaActive||!productId)return;
 // #1030: a confirmed purchase can change the Premium right; reread it once.
 void refreshCommerce(true);
 if(lumenEntitlementsState!=='ready')return;
 const first=canonicalQuestList().find(q=>q.packId===productId);
 showPurchaseThanks(document,purchaseThanksModel({productId,packs:CONTENT_PACKS,t}),{onExplore:()=>openJourneyMap(true,first?{constellationId:first.constellationId,detail:true}:{})});
}
// Back from Stripe: ask the server, which reads the payment back from Stripe. « Achat
// confirmé » only after the server confirmed and the entitlements were reloaded.
let stripeReturnInFlight=false;
async function handleStripeReturn(){
 const cue=stripeCheckoutReturn;if(!cue||stripeReturnInFlight||!lumenUser||qaActive)return;
 stripeCheckoutReturn=null;
 if(cue.kind==='cancel')journal().checkoutCancel({channel:'web'});
 if(cue.kind==='cancel'||!cue.sessionId){showPurchaseStatus(stripeMessage(cue.kind==='cancel'?'cancel':'unknown'));return}
 stripeReturnInFlight=true;const owner=lumenUser.id;
 try{
  showPurchaseStatus(stripeMessage('checking'));
  const result=await waitForStripeConfirmation({check:async()=>{const t=await stripeTransport();return t&&lumenUser?.id===owner?stripeSessionStatus({...t,sessionId:cue.sessionId}):{status:'error'}},
   onProgress:r=>{if(lumenUser?.id===owner)showPurchaseStatus(stripeMessage(r.status==='pending'?'pending':'checking'))}});
  if(lumenUser?.id!==owner)return;
  if(result.status==='paid'){await loadEntitlements();if(lumenUser?.id!==owner)return;skyNavigation.render()}
  showPurchaseStatus(stripeMessage(result.status==='open'?'pending':result.status));
  if(result.status==='paid')thankForPurchase(result.productId);
 }finally{stripeReturnInFlight=false}
}
// After a verified hydration: server-checked mastery unlocks (#728), automatic purchase
// restore (Play #729, Stripe #730) and the Stripe return.
function afterVerifiedHydration(){refreshAdventureOffer?.('mastery');void maybeClaimMasteryUnlocks();void maybeRestorePlayPurchases();void preparePlayPurchaseAccount();void refreshPaymentChannel().finally(()=>handleStripeReturn()).finally(()=>void maybeRestoreStripePurchases()).finally(()=>resumePremiumAfterAccount())}
window.addEventListener('online',()=>{
 if(isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp)void maybeRestorePlayPurchases();
});
// #823/#833: a purchase finished while Lumen was in the background (pending payment,
// network lost after the Play sheet) is checked again on return, at most once a minute.
const playForegroundRecovery=createForegroundRecovery({run:()=>void maybeRestorePlayPurchases()});
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&lumenUser&&!qaActive&&(isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp))playForegroundRecovery();
});
// #731: offer shown on a locked Adventure. Purchases stay disabled until a payment
// provider is connected (#729/#730); the free path claims a server-verified mastery unlock.
function renderAdventureOffer(container,pack,{close}={}){
 const readOffer=()=>{
  const model=mapCatalogueOverride||playerMapModel();
  const packs=model.skies.flatMap(s=>s.packs);
  if(!packs.some(p=>p.id===pack.id))return null;
  let cachedAccount=false;
  if(!qaActive&&!lumenUser){try{cachedAccount=!!localStorage.getItem('lumenCloudOwnerId')}catch{}}
  const masteryPending=!qaActive&&(authSessionPending||!!lumenUser&&!cloudProfileReady);
  const masteryStatus=masteryPending?(cloudProfileFailure||navigator.onLine===false?'unavailable':'loading'):cachedAccount?'unavailable':'ready';
  const inPlay=isPlayDistributedApp(window)||playPriceLoader.snapshot().playApp;
  const masteryConfirmed=lumenEntitlementsState==='ready'&&lumenEntitlements.some(e=>e?.entitlement===pack.id&&e.source==='mastery');
  return adventureOfferModel({pack,packs,t,quests:canonicalQuestList(),progress:lumenProgress,signedIn:!!lumenUser&&!qaActive,accounts:!qaActive,masteryStatus,masteryConfirmed,
   purchasesAvailable:(inPlay?playBoundCheckoutAvailable()&&!!playBilling:stripeAvailable()||visitorPurchaseAvailable())&&!qaActive,boughtSingle:lumenEntitlements.some(e=>e?.source==='purchase'),...(modulePauses.isPaused('purchases')?{purchasesAvailable:false}:{}),prices:playPriceLabels,
   skyProgress:mainSkyProgress.owner&&mainSkyProgress.owner===lumenUser?.id?mainSkyProgress.data:null,
   pricesRequired:inPlay,priceStatus:playPriceLoader.snapshot().status,priceErrors:playPriceLoader.snapshot().errors,
   premium:premiumOfferAvailable()&&!commerce.state.premium?{product:PREMIUM_PRODUCT_ID,priceCents:commerce.state.config.premiumPriceCents}:null});
 };
 // #1175: an adventure of Premium has no other offer; without one there is nothing to sell.
 refreshVisitorPaymentChannel();
 const offer=readOffer();if(!offer||offer.premiumOnly&&!offer.premium)return false;
 const onContinue=()=>{close?.();skyNavigation.render()};
 const onClaim=async button=>{
  const owner=lumenUser?.id;
  if(!owner||!cloudProfileReady)return;
  button.disabled=true;button.textContent='Vérification…';
  await maybeClaimMasteryUnlocks({retry:true});
  if(lumenUser?.id!==owner||!cloudProfileReady||!button.isConnected)return;
  const owned=lumenEntitlementsState==='ready'&&lumenEntitlements.some(e=>e?.entitlement===pack.id&&e.source==='mastery');
  if(owned)onContinue();
  else{button.disabled=false;button.textContent='Réessayer la vérification'}
 };
 const mounted=mountAdventureOffer(container,offer,{t,locale:localePreference?.locale,
  onRetry:()=>{playBillingReady=playPriceLoader.load()},
  // #1240: the purchase resumes after the account is ready (see resumePremiumAfterAccount).
  onSignIn:()=>{try{sessionStorage.setItem(RESUME_PREMIUM_KEY,'1')}catch{}close?.();openAccountFrom('premium','signup')},
  playCheckoutPaused:offer.pricesRequired&&!playCheckoutOpen({released:PLAY_CHECKOUT_AVAILABLE,capabilities:lumenCapabilities}),
  // #863: the manual result stays inside the shop; a clean success is shown briefly.
  onRestorePlay:offer.pricesRequired&&offer.signedIn?async()=>{
   const owner=lumenUser?.id,client=lumenSupabase;
   const outcome=await restorePlayForCurrentAccount();
   if(lumenUser?.id!==owner||lumenSupabase!==client)return '';
   reportPlayRestore(outcome,owner,client);
   const text=playRestoreMessage(outcome,{manual:true,focus:toPlayProductId(pack.id)});
   const clean=!!outcome&&!outcome.unavailable&&!outcome.rightsUnavailable&&outcome.results.some(r=>r.status==='paid')
    &&!outcome.results.some(r=>['error','pending','owned_elsewhere','account_unverified','offer_not_eligible'].includes(r.status)||(r.status==='paid'&&!r.acknowledged));
   const retry=!!outcome&&(!!outcome.unavailable||!!outcome.rightsUnavailable||outcome.results.some(r=>r.status==='error'));
   return {text,transient:clean,retry};
  }:null,
  onBuy:purchaseAdventure,onClaim,onContinue,onCta:product=>journal().cta({product})
 });
 const progressLine=mounted.querySelector('[data-offer-purchase-progress]');
 const offerCards=mounted.querySelector('[data-offer-cards]');
 let progressRequest=0;
 const refreshPurchaseProgress=async()=>{
  // #1175: a Premium-only Adventure has no purchase count to show.
  if(!progressLine||!offerCards)return;
  const request=++progressRequest;
  const owner=lumenUser?.id,client=lumenSupabase;
  progressLine.textContent='';progressLine.hidden=true;offerCards.hidden=false;
  const waiver=mounted.querySelector('[data-offer="waiver"]');
  if(waiver?.parentElement)waiver.parentElement.hidden=false;
  if(!owner||!client||qaActive||lumenEntitlementsState!=='ready')return;
  try{
   const {data,error}=await client.rpc('lumen_get_main_sky_purchase_progress',{p_expected_user_id:owner});
   if(error||request!==progressRequest||lumenUser?.id!==owner||lumenSupabase!==client||container.firstElementChild!==mounted)return;
   // #865: the server decides the whole-sky offer. Re-render once if it changes it.
   const before=readOffer();
   mainSkyProgress={owner,data};
   const after=readOffer();
   if(before&&after&&(before.showSky!==after.showSky||before.skyProduct!==after.skyProduct||before.skyPrice!==after.skyPrice)){renderAdventureOffer(container,pack,{close});return}
   const message=purchaseProgressMessage(data,t);
   progressLine.textContent=message;progressLine.hidden=!message;
   if(message&&data.unlocked){
    offerCards.hidden=true;
    if(waiver?.parentElement)waiver.parentElement.hidden=true;
   }
  }catch{/* The server has not confirmed a count. */}
 };
 void refreshPurchaseProgress();
 refreshAdventureOffer=mode=>{
  if(!container.isConnected||container.firstElementChild!==mounted||container.closest('[hidden]'))return;
  if(mode==='mastery'){
   const current=readOffer();
   if(current)updateAdventureOfferMastery(mounted.querySelector('[data-offer-mastery]'),current,{onClaim,onContinue,t});
   void refreshPurchaseProgress();
  }else renderAdventureOffer(container,pack,{close});
 };
 return true;
}
// #728: ask the server for the next Adventure once the previous one is 100% mastered.
// The server recomputes mastery from its own records; one attempt per launch, plus one
// per local mastery event (the victory may still be pending on the server).
const masteryClaimsTried=new Set();
async function maybeClaimMasteryUnlocks({retry=false}={}){
 if(!lumenUser||!lumenSupabase||qaActive||!cloudProfileReady)return;
 const owner=lumenUser.id,client=lumenSupabase;
 const candidates=masteryUnlockCandidates({packs:CONTENT_PACKS,quests:canonicalQuestList(),progress:lumenProgress,entitlements:lumenEntitlements})
  .filter(id=>retry||!masteryClaimsTried.has(owner+'/'+id));
 if(!candidates.length)return;
 for(const id of candidates)masteryClaimsTried.add(owner+'/'+id);
 const unlocked=await claimMasteryUnlocks({client,owner,candidates,stillCurrent:()=>lumenUser?.id===owner&&lumenSupabase===client});
 if(unlocked.length&&lumenUser?.id===owner)await loadEntitlements();
}
const masteryPulses=new Map();
// The quest whose confirmed victory just completed the mastery of its constellation. Read
// once by the result screen, so that a later replay never announces it again.
let masteryArrival=null;
function takeMasteryArrival(questId){
 const event=masteryArrival;masteryArrival=null;
 return !!event&&event.questId===questId&&event.owner===(lumenUser?.id??null);
}
function constellationMastery(entry){return celestialScope(lumenProgress,canonicalConstellationQuests(entry.id))}
function takeMasteryPulse(entry){
 const pulse=masteryPulses.get(entry.id);
 const current=constellationMastery(entry);
 if(!pulse)return null;
 if(pulse.owner!==(lumenUser?.id??null)||pulse.signature!==current.signature||pulse.ratio!==current.ratio){masteryPulses.delete(entry.id);return null}
 pulse.startedAt??=Date.now();
 const elapsed=Date.now()-pulse.startedAt;
 if(elapsed>=(pulse.full?1600:1000)){masteryPulses.delete(entry.id);return null}
 // Repeated map renders resume the same brief playhead, never restart it.
 return {...pulse,elapsed};
}
function prepareCelestialVictory(before,quest,firstCompletion,recovered=false){
 const transition=celestialTransition(before,lumenProgress,quest,canonicalQuestList(),{firstCompletion,recovered});
 celestialPending=transition.kind?{...transition,quest,owner:lumenUser?.id??null}:null;
 if(transition.kind==='adventure-mastery'||transition.kind==='campaign-mastery')void maybeClaimMasteryUnlocks({retry:true});
 masteryArrival=transition.pulse?.full?{questId:quest.id,owner:lumenUser?.id??null}:null;
 if(transition.pulse)masteryPulses.set(quest.constellationId,{...transition.pulse,owner:lumenUser?.id??null});
}
function celestialQuestAvailable(quest){return quest.legacyIndex===null?canonicalQuestAvailable(quest):questIsAccessible(quest.legacyIndex)}
function startCelestialQuest(quest,filtered=false,{confirmedCooldown=false}={}){
 if(!celestialQuestAvailable(quest))return false;
 if(quest.legacyIndex===null)return startCanonicalQuest(quest);
 if(!confirmedCooldown&&!questIsCompleted(lumenProgress,quest.id)&&questPauseRemaining(quest)){
  showReplayCooldown(quest,()=>startCelestialQuest(quest,filtered,{confirmedCooldown:true}));return true;
 }
 leavePendingVictoryForNavigation();
 if(['COMPLETED','ABANDONED'].includes(attemptEngine.snapshot()?.state))attemptEngine.clear();
 canonicalActiveQuest=null;levelIndex=quest.legacyIndex;replayMode=false;socialChallenge=null;
 document.getElementById('mapModal').hidden=true;
 for(const id of ['undo','hint','autoCross'])document.getElementById(id).disabled=false;
 loadPuzzle(null,filtered);usedHintThisGame=false;refreshJourney();return true;
}
// #705 test aid (admin cockpit only): open the real adventure-mastery celebration
// for the current quest's adventure. Presentation only: no progression, badge,
// reward, attempt or save is written; no challenge is offered.
function previewAdventureMastery(){
 const quest=activeQuest();
 if(!quest?.packId||celebrated||pendingVictoryView)return false;
 // #705: fill time, badges and the real board of this quest like a final
 // victory would, instead of inheriting a previous screen (review) state.
 victoryPresentation.clear();victoryCelebration.clear();rankingView.clear();
 const view=readQuestView(quest,lumenProgress,(quest?canonicalConstellationQuests(quest.constellationId):[]),CONTENT_CONSTELLATIONS);
 const rankingExpected=fillSavedPerformance(quest,questReviewModel({quest,badges:view.badges,record:questPerformanceRecord(quest,lumenProgress),format:formatDuration,t}));
 const share=document.getElementById('successShare'),shareHidden=share?.hidden;
 celestialPending={kind:'adventure-mastery',quest,owner:lumenUser?.id??null,after:captureCelestialProgress(lumenProgress,quest,canonicalQuestList())};
 let shown=false;
 try{if(share)share.hidden=true;shown=showCelestialVictory()}catch(error){celestialCelebration.clear();celestialPending=null;console.warn('Mastery preview unavailable',error)}
 finally{if(share)share.hidden=shareHidden}
 if(!shown){victoryFacts=null;return false}
 const reveal=document.getElementById('skyReveal');reveal.hidden=false;reveal.tabIndex=-1;reveal.focus({preventScroll:true});
 if(rankingExpected){rankingView.show(quest,null,{review:true});rankingView.mount()}
 return true;
}
function showCelestialVictory(){
 const event=celestialPending;celestialPending=null;
 if(!event||event.owner!==(lumenUser?.id??null)||event.quest.id!==activeQuest().id)return false;
 const adventure=event.kind!=='constellation',campaign=event.kind==='campaign'||event.kind==='campaign-mastery',mastery=event.kind==='campaign-mastery'||event.kind==='adventure-mastery',q=event.quest,quests=canonicalQuestList();
 const model=playerMapModel();
 const pack=model.skies.flatMap(s=>s.packs).find(p=>p.id===q.packId);
 const entries=adventure?CONTENT_CONSTELLATIONS.filter(c=>quests.some(x=>x.constellationId===c.id&&x.packId===q.packId)):CONTENT_CONSTELLATIONS.filter(c=>c.id===q.constellationId);
 const ordered=[...entries.filter(c=>c.id===q.constellationId),...entries.filter(c=>c.id!==q.constellationId)];
 const summary=campaign?event.after.campaign:adventure?event.after.adventure:event.after.constellation;
 const constellationCount=campaign?new Set(quests.map(x=>x.constellationId)).size:entries.length;
 const count=adventure?t('celebration.constellationCount',{count:constellationCount})+' · ':'';
 const numbers=new Intl.NumberFormat(localePreference?.locale??'fr');
 const badgeText=Object.entries(summary.badges).map(([key,n])=>numbers.format(n)+' '+t('results.'+key)).join(' · ');
 const columns=matchMedia('(max-width:600px) and (orientation:portrait)').matches?Math.min(3,Math.max(1,ordered.length)):Math.ceil(Math.sqrt(Math.max(1,ordered.length)*2)),rows=Math.ceil(ordered.length/columns);
 const vault=adventure?'<svg class="celestial-vault" viewBox="0 0 290 115" preserveAspectRatio="none" aria-hidden="true">'+milkyWaySvg('adventure:'+q.packId,1)+'</svg>':'';
 const art='<div class="celestial-scene'+(adventure?' celestial-panorama':'')+'" style="--celestial-columns:'+columns+';--celestial-shift-x:'+((columns-1)*50)+'%;--celestial-shift-y:'+((rows-1)*50)+'%">'+vault+ordered.map((entry,i)=>{
  const scope=celestialScope(lumenProgress,quests.filter(x=>x.constellationId===entry.id));
  return '<figure class="celestial-figure" style="--celestial-order:'+i+';--celestial-cascade:'+(i/Math.max(1,ordered.length-1)*1)+'s"><svg viewBox="0 0 290 115" aria-hidden="true">'+milkyWaySvg(entry.id,.4)+astronomicalPrimarySvg(entry,scope.completed,scope.total,i===0?Math.max(0,scope.completed-1):scope.completed)+'</svg><figcaption>'+adminEsc(expansionFigures.chapterOf(entry.id)===null?entry.label:skyNavigation.displayName(entry))+'</figcaption></figure>';
 }).join('')+(mastery?Array.from({length:10},(_,i)=>'<i class="mastery-spark" aria-hidden="true" style="--spark-x:'+((i*37)%100)+'%;--spark-y:'+((i*61+17)%100)+'%;--spark-order:'+i+'"></i>').join(''):'')+'</div>';
 const leave=action=>()=>{closeUnifiedSkyReveal();hideSuccess();action()};
 const sky=()=>openJourneyMap(false,{constellationId:q.constellationId});
 const nextPack=pack&&model.skies.find(s=>s.id===pack.skyId)?.packs.find((p,i,list)=>list[i-1]?.id===pack.id);
 const packEntries=CONTENT_CONSTELLATIONS.filter(c=>c.packId===q.packId),following=packEntries.slice(packEntries.findIndex(c=>c.id===q.constellationId)+1);
 const next=adventure?nextPack?.accessible&&quests.find(x=>x.packId===nextPack.id&&!questIsCompleted(lumenProgress,x.id)&&celestialQuestAvailable(x)):following.flatMap(c=>quests.filter(x=>x.constellationId===c.id)).find(x=>!questIsCompleted(lumenProgress,x.id)&&celestialQuestAvailable(x));
 const filtered=inBadgeJourney(),filteredNext=filtered&&nextBadgeJourneyQuest();
 const primary=filtered?{label:t(filteredNext?'victory.next':'results.mySky'),run:leave(handleSuccessAdvance)}:next?{label:t(adventure?'celebration.nextAdventure':'celebration.nextConstellation'),run:leave(()=>startCelestialQuest(next))}:{label:t(adventure?'celebration.viewSky':'sky.back'),run:leave(sky)};
 const entry=entries.find(c=>c.id===q.constellationId);
 const challenge=document.getElementById('successShare');
 const name=entry?skyNavigation.displayName(entry):q.constellationId;
 const narrative=(localePreference?.locale??'fr')==='fr'?pack?.narrative:null;
 // #1265: the gesture of the constellation, the fresco and the line of the adventure,
 // for chapters III to X only (nothing for a constellation of chapters I and II).
 const ending=celestialEnding({celebration:EXPANSION_CONTENT.celebration(chapterOfSky(pack?.skyId)?.id),kind:event.kind,constellationId:q.constellationId,packId:q.packId,language:localePreference?.locale??'fr'});
 const titleKey=mastery?(campaign?'celebration.skyMastered':'celebration.adventureMastered'):campaign?'celebration.skyComplete':adventure?'celebration.adventureComplete':'celebration.constellationComplete';
 const shown=celestialCelebration.show({kind:event.kind,title:t(titleKey,{name}),
  // #886: mastery gets its own valorising message; detailed statistics stay below.
  gesture:ending.gesture??null,fresco:ending.fresco??null,
  copy:mastery?t(campaign?'results.masteryCampaignCopy':'results.masteryAdventureCopy'):ending.line||narrative||t(campaign?'celebration.skyCopy':adventure?'celebration.adventureCopy':'celebration.constellationCopy'),
  summary:(campaign&&!mastery?t('celebration.skyBadges')+' ':'')+count+t('celebration.progress',summary)+' · '+badgeText,art,primary,
  // #705: no « Revoir mon aventure »: it duplicated the sky navigation below the fold.
  secondary:(filtered?filteredNext:next)?{label:t('results.mySky'),run:leave(sky)}:null,review:null,
  share:challenge&&!challenge.hidden?{label:t('victory.challenge'),disabled:challenge.disabled,remarkable:challenge.classList.contains('remarkable'),run:()=>challenge.click()}:null});
 // #886: first real mastery only (this event), never on refresh or consultation.
 if(shown&&mastery){
  const host=document.getElementById('skyReveal'),parade=entries.map(entry=>{const scope=celestialScope(lumenProgress,quests.filter(x=>x.constellationId===entry.id));
   return {svg:'<svg viewBox="0 0 290 115" aria-hidden="true">'+astronomicalPrimarySvg(entry,scope.total,scope.total,scope.total)+'</svg>',label:adminEsc(entry.label)}});
  playMasteryPrelude(host,{figures:parade,skipLabel:t('results.masterySkip'),reducedMotion:!!matchMedia('(prefers-reduced-motion: reduce)').matches});
 }
 if(shown){adventurePending=null;endgamePending=false;if(event.kind==='campaign'){try{localStorage.setItem(endgameSeenKey(),'1')}catch(_){}trackLumenEvent('campaign_completed',null,{content_quests:summary.total,constellations:new Set(quests.map(x=>x.constellationId)).size,stars:summary.stars})}}
 return shown;
}
let mapConstellation=0,mapCatalogueOverride=null,playReviewReturn=null;
// #1175 · Chapter transition. Announced once per device and account when a chapter is
// finished and the next one is in the map; presentation only, nothing is written to
// the progress. The admin preview shows the same screen and the staged Chapter II in
// Mon ciel without the « seen » mark, a grid or a purchase.
const chapterCelebration=createChapterCelebration({document,sounds:{opening:chapterOpeningSound,pop:chapterPopSound,complete:chapterCompleteSound,abyss:chapterAbyssSound}});
// #1194: invitation to the Android application, for an account an administrator enabled
// by hand. Asked at most once per Web session, with Mon ciel open (never over a grid),
// and never blocking. Each of the three answers pauses it for three days: on the server
// for the account, and on this device in case the answer did not reach the server.
const playInvitation=createPlayInvitation({document});
let playInvitationPending=false,playInvitationShown=false;
const playInvitationOnline=()=>!networkUnavailable&&navigator.onLine!==false;
async function maybeShowPlayInvitation(){
 const owner=lumenUser?.id,client=lumenSupabase,map=document.getElementById('mapModal');
 if(!playInstall||playInvitationPending||playInvitation.active()||accountOverlayVisible()||installOverlayVisible(["installOptin"])||chapterCelebration.active()||!cloudProfileReady||!client||!map||map.hidden)return;
 const busy=!!socialChallenge||!!firstWelcome?.active||celebrated||!!pendingVictoryView||chapterPreview;
 if(!playInvitationMayAsk({context:playInvitationContext(pushContext(window)),owner,qa:qaActive,busy,online:playInvitationOnline(),sessionStorage}))return;
 playInvitationPending=true;markPlayInvitationAsked(sessionStorage);
 let invite=false,since=null;try{({invite,since}=await readPlayInvitation(client))}finally{playInvitationPending=false}
 if(invite&&playInvitationPaused({owner,since,localStorage}))return;
 if(!invite||lumenUser?.id!==owner||lumenSupabase!==client||map.hidden||socialChallenge||chapterCelebration.active()||accountOverlayVisible()||installOverlayVisible(["installOptin"]))return;
 // #1192: the server keeps the funnel of invited accounts; the optional event stays.
 const report=(name,action,extra={})=>{reportPlayInvitationEvent(client,action);trackLumenEvent(name,null,{surface:'play_invitation',...extra})};
 // A tap is an answer, not a proof: whatever the link then does, the pause starts.
 const answer=(name,action,extra)=>{markPlayInvitationAnswered({owner,since,localStorage});report(name,action,extra)};
 playInvitationShown=true;report('pwa_install_offer','shown');
 playInvitation.show({
  labels:{title:t('playInvite.title'),copy:t('playInvite.copy'),install:t('playInvite.install'),open:t('playInvite.open'),stay:t('playInvite.stay')},
  onInstall:()=>answer('pwa_install_choice','install',{choice:'install'}),
  onOpen:()=>answer('pwa_install_choice','open_app',{choice:'open_app'}),
  onStay:()=>answer('pwa_install_later','later')});
}
// A native session says so at most once a day: an invited account then stops being
// invited on the Web. An account that is not invited leaves no trace on the server.
function reportPlayNativeSession(){
 const owner=lumenUser?.id;
 if(!lumenSupabase||!playNativeReportDue({context:playInvitationContext(pushContext(window)),owner,qa:qaActive,online:playInvitationOnline(),localStorage,day:civilDay()}))return;
 void readPlayInvitation(lumenSupabase,true);
}
let chapterPreview=false;
// #1175: the one map model shown to the player. A chapter is in it only once the chapter
// before it is finished (quests, not badges); the admin preview alone bypasses this.
function playerMapModel(){return earnedChaptersMap(contentMapModel(adventureAccessEntitlements(),{progress:lumenProgress,attempt:attemptEngine.snapshot(),entitlementsState:adventureEntitlementsState()}),lumenProgress,canonicalQuestList())}
const chapterMapModel=()=>mapCatalogueOverride||playerMapModel();
// In a QA scenario the « seen » mark stays in the QA profile: the real account keeps its own.
const chapterSeenStorageKey=(id,owner)=>(qaActive?'lumenQa':'')+chapterSeenKey(id,owner);
// #1266: a chapter scenario holds the endings of its earlier chapters as already shown.
const qaSeenChapters=qaScenario?qaScenarioSeenChapters(qaScenario):[];
function chapterSeen(id){if(qaSeenChapters.includes(id))return true;try{return localStorage.getItem(chapterSeenStorageKey(id,lumenUser?.id))==='1'}catch(_){return false}}
// #1266: the drawings of a chapter from III arrive on demand, and its scene would be
// empty without them. True when they are there; otherwise they are asked for, `then`
// runs when they land, and nothing is shown or marked as seen meanwhile.
function chapterDrawingsReady(due,then){
 const chapter=due.finished.expansion?due.finished.number:null;
 if(chapter===null||expansionFigures.loaded(chapter))return true;
 void expansionFigures.ensure(chapter).then(ready=>{if(ready)then()});
 return false;
}
// #1303 « Compléter mon ciel »: the first solved quest, in catalogue order, with a badge
// still to earn in an adventure the player can open. Its own choice of target: the
// welcome help of Mon ciel (#1241) keeps its own.
function skyCompletionTarget(){
 const open=new Set((chapterMapModel().skies||[]).flatMap(sky=>sky.packs||[]).filter(pack=>pack.accessible).map(pack=>pack.id));
 return firstQuestToPerfect(canonicalQuestList(),lumenProgress,quest=>open.has(quest.packId));
}
function showChapterTransition(due,preview=false,opening=null,replayOrigin=null){
 const owner=lumenUser?.id??null;
 // Never in the admin preview, whose sky is not the player's.
 const completeTarget=preview?null:skyCompletionTarget();
 // The real drawings of the finished constellations, one wave per adventure.
 const waves=due.packs.map(pack=>(pack.constellations??[]).map(entry=>{const figure=verifiedAstronomicalFigure(entry)??expansionDrawing(entry.id,REVEAL_STEPS,REVEAL_STEPS);return figure?{id:entry.id,pts:figure.pts,edges:figure.edges}:null}).filter(Boolean));
 const replay=!!replayOrigin;
 const done=()=>{if(!preview&&!replay)try{localStorage.setItem(chapterSeenStorageKey(due.finished.id,owner),'1')}catch(_){}};
 // #1265: a chapter from III plays its own scene and its own words; chapters I and II
 // keep theirs (no celebration entry, no theme).
 const ending=chapterEnding({due,celebration:EXPANSION_CONTENT.celebration(due.finished.id),language:localePreference?.locale??'fr',t,replay,completeSky:!!completeTarget,
  adventureName:due.pack?adventureDisplayName(due.pack,t):''});
 return chapterCelebration.show({waves,opening,replay,returnFocus:replayOrigin??document.activeElement,
  theme:ending.theme,labels:ending.labels,
  onLater:done,
  // #1303: Mon ciel, filter « À compléter » on and explained, on the quest to complete
  // first. The quest is highlighted, never opened: no board, no attempt, no timer.
  onComplete:()=>{done();
   const overlay=document.getElementById('endgameOverlay');if(overlay)overlay.hidden=true;
   openJourneyMap(false);
   // Read again: the progress may have moved while the celebration was open.
   const target=skyCompletionTarget()??completeTarget,sky=ensureV2Sky();
   if(!sky?.completeFrom({questId:target.id,constellationId:target.constellationId}))return;
   syncV2Hints();
   requestAnimationFrame(()=>{
    const row=document.querySelector('#v2Sky .v2-quest-row[data-guided="complete"]');
    document.getElementById('v2FilterHelp')?.scrollIntoView({block:'nearest'});
    row?.scrollIntoView({block:'nearest'});row?.focus({preventScroll:true});
   });
  },
  onExplore:()=>{done();
   const overlay=document.getElementById('endgameOverlay');if(overlay)overlay.hidden=true;
   if(preview){mapCatalogueOverride=chapterIIPreviewMap(chapterMapModel());chapterPreview=true}
   openJourneyMap(false,{keepChapterPreview:preview});
   ensureV2Sky()?.showAdventure(due.pack.id);
   // Without the right to the next chapter, its offer follows at once: the player
   // does not have to touch a locked constellation to learn how to enter.
   const next=(chapterMapModel().skies||[]).flatMap(sky=>sky.packs||[]).find(pack=>pack.id===due.pack.id);
   if(next&&!next.accessible)skyNavigation.showLocked(next,null,'chapter_transition');
  }});
}
// lastVictory: the constellation of the quest just won, when the transition follows it.
function maybeShowChapterTransition(lastVictory=null){
 if(chapterCelebration.active())return true;
 // QA stays silent, except in a prepared scenario made to check this very announcement.
 if(chapterPreview||qaActive&&!qaScenario)return false;
 const due=chapterTransitionDue({model:chapterMapModel(),progress:lumenProgress,quests:canonicalQuestList(),seen:chapterSeen});
 if(!due)return false;
 // Announced in Mon ciel as soon as the drawings land, if the player is still there.
 if(!chapterDrawingsReady(due,()=>{if(!document.getElementById('mapModal').hidden)maybeShowChapterTransition(lastVictory)}))return false;
 return showChapterTransition(due,false,lastVictory);
}
// #1228: consult the same scene from Mon ciel without consulting or recording
// the first-announcement marker. A live, completed chapter remains the authority.
// #1266: with more than two chapters the replay names the chapter chosen in the menu.
function chapterReplayModel(chapterId=null){
 return chapterTransitionDue({model:chapterMapModel(),progress:lumenProgress,quests:canonicalQuestList(),chapterId});
}
function replayChapterTransition(origin,chapterId=null){
 if(chapterCelebration.active())return false;
 const due=chapterReplayModel(chapterId);
 if(!due)return false;
 if(!chapterDrawingsReady(due,()=>replayChapterTransition(origin,chapterId)))return true;
 return showChapterTransition(due,false,null,origin);
}
function previewChapterTransition(){
 if(celebrated||pendingVictoryView||chapterCelebration.active())return false;
 const due=chapterTransitionDue({model:chapterIIPreviewMap(chapterMapModel()),progress:lumenProgress,quests:canonicalQuestList(),force:true});
 return due?showChapterTransition(due,true):false;
}

const playReviewNavigation=createPlayReviewNavigation(()=>{
 if(qaActive||!cloudProfileReady||networkUnavailable||navigator.onLine===false||
    !lumenUser||!lumenSupabase||adventureEntitlementsState()!=='ready'||socialChallenge||learningReplayActive()||
    gameplaySyncState().profile!=='confirmed')return null;
 return {owner:lumenUser.id,client:lumenSupabase,generation:cloudHydrationGeneration};
});
function playReviewAttemptId(quest){return quest.legacyIndex===null?quest.id:quest.legacyIndex+1}
function mapQuestAccess(quest,as={}){
 const access=quest.legacyIndex===null?canonicalQuestAccess(quest,as):legacyQuestAccess(quest.legacyIndex,as);
 if(access.status!=='prerequisite'||!playReviewNavigation.available())return access;
 const pack=CONTENT_PACKS.find(p=>p.id===quest.packId);
 return playReviewQuestDecision(access,hasPackAccess(pack,adventureAccessEntitlements(),lumenProgress,campaignAccessAttempt()));
}
// #1365: a guest reads the same access as an account (no quest behind an account).
function skyQuestAccess(quest){return mapQuestAccess(quest)}
function renderPlayReviewStatus(message=''){
 const status=document.getElementById('playReviewStatus');
 status.hidden=!message&&!playReviewNavigation.available();
 status.textContent=message||'Mode revue Play · Choisis une quête dans une Aventure accessible.';
}
async function refreshPlayReviewMap(){
 const status=document.getElementById('playReviewStatus');
 const wasVisible=!status.hidden,confirmed=await playReviewNavigation.refresh();
 if((wasVisible||confirmed)&&!document.getElementById('mapModal').hidden)renderMap();
}
async function openPlayReviewMapFromLearning(){
 if(await playReviewNavigation.refresh()&&playReviewNavigation.available())openJourneyMap(true);
}
async function openPlayReviewQuest(quest,{resume=false,replay=false,confirmedCooldown=false,filtered=false}={}){
 const modal=document.getElementById('mapModal'),selected=skyNavigation.selectedConstellation();
 const generation=cloudHydrationGeneration;
 if(modal.hidden)return;
 const confirmed=await playReviewNavigation.refresh();
 if(modal.hidden||selected!==skyNavigation.selectedConstellation()||generation!==cloudHydrationGeneration)return;
 if(!confirmed||!playReviewNavigation.available()){
  renderMap();
  if(navigator.onLine!==false)renderPlayReviewStatus('Mode revue Play indisponible. Ouvre de nouveau Mon ciel pour réessayer.');
  return;
 }
 const access=mapQuestAccess(quest);
 if(access.status!=='ready'||canonicalVictoryInFlight||legacyVictoryBusy)return;
 const target=playReviewAttemptId(quest);
 const attempt=attemptEngine.snapshot();
 if(attempt?.questId===target&&attempt.startedAt&&['RUNNING','PAUSED'].includes(attempt.state)){
  modal.dataset.advanceOnClose='';
  closeMapOverlay();return;
 }
 const completed=questIsCompleted(lumenProgress,quest.id);
 if(!resume&&!replay&&completed){openQuestReview(quest,{playReview:true,filtered});return}
 if((completed?replay:!resume)&&!confirmedCooldown&&questCooldownRemaining(quest)){
  showReplayCooldown(quest,()=>void openPlayReviewQuest(quest,{replay,confirmedCooldown:true,filtered}));return;
 }
 leavePendingVictoryForNavigation();
 let selection;
 try{selection=switchPlayReviewAttempt(localStorage,attemptEngine.storageKey,lumenUser.id,attemptEngine.snapshot(),target)}
 catch{renderPlayReviewStatus('Changement de quête impossible. La tentative est conservée.');return}
 canonicalActiveQuest=quest.legacyIndex===null?quest:null;
 canonicalResumeOwner=canonicalActiveQuest?lumenUser.id:null;
 levelIndex=quest.legacyIndex??Math.max(0,Math.min(currentQuestPosition(),currentQuestLimit()-1));
 replayMode=selection.saved?selection.saved.mode==='replay':completed;
 modal.hidden=true;modal.dataset.advanceOnClose='';
 for(const id of ['undo','hint','autoCross'])document.getElementById(id).disabled=false;
 loadPuzzle(access.reason==='play-review'?quest.id:null,filtered);usedHintThisGame=false;
 playReviewReturn={questId:quest.id,generation};
 selection.commit();
}
window.addEventListener('offline',()=>{
 playReviewNavigation.clear();
 if(!document.getElementById('mapModal').hidden&&!document.getElementById('playReviewStatus').hidden)renderMap();
});
window.addEventListener('online',()=>{
 if(!document.getElementById('mapModal').hidden)void refreshPlayReviewMap();
});
const skyNavigation=createSkyNavigation({onRanking:options=>groupRanking?.open(options),renderLockedOffer:renderAdventureOffer,onOfferOpen:onShopOpen,onOfferClose:()=>journal().closeVisit(),t,locale:()=>localePreference?.locale??"fr",document,getModel:()=>mapCatalogueOverride||playerMapModel(),getQuest:()=>currentQuestPosition(),
 getSolved:i=>!!lumenProgress.solved[i],
 getCanonicalQuests:id=>canonicalConstellationQuests(id),
 getCanonicalSolved:q=>questIsCompleted(lumenProgress,q.id),
 getCanonicalAvailable:q=>mapQuestAccess(q).status==='ready',getCanonicalPackQuests:id=>canonicalPackQuests(id),
 getLit:entry=>canonicalScopeProgress(lumenProgress,{constellationId:entry.id}).completed,
 // #1266: a constellation of chapters III to X has no historical star shape, and the
 // earlier map (still rendered under the V2 sky) draws nothing of it.
 getShape:entry=>entry.expansion?null:({...astronomicalDisplayShape(entry.shape||CONSTELLATIONS[entry.legacyIndex]),count:canonicalScopeProgress(lumenProgress,{constellationId:entry.id}).total}),
 getMastered:entry=>canonicalScopeProgress(lumenProgress,{constellationId:entry.id}).mastered,
 getMastery:constellationMastery,takeMasteryPulse,getAdventureMastery:pack=>celestialScope(lumenProgress,canonicalPackQuests(pack.id)),
 getBadgeCounts:entry=>canonicalScopeProgress(lumenProgress,entry.constellations?{packId:entry.id}:{constellationId:entry.id}).badges,onConstellation:entry=>{if(entry.canonicalOnly){renderMap();return}if(mapConstellationRange(entry.legacyIndex)){mapConstellation=entry.legacyIndex;renderMap()}}});
// #1081 PR 2: the V2 Mon ciel overview (same model, progress and access decisions as V1).
// #1266: the card of a constellation of chapters III to X, built on the first one shown.
let expansionCardMaker=null;
function expansionCardButton(entry){
 expansionCardMaker??=createExpansionCardDialog(document,{t,locale:()=>localePreference?.locale||'fr',displayName:item=>skyNavigation.displayName(item)});
 return expansionCardMaker(entry);
}
// #1500: the Imaginary Sky has story cards too; the real sky keeps its astronomy sheet.
const constellationSheetButton=entry=>expansionCardButton(entry)||(entry.expansion?null:skyNavigation.createFactButton(entry));
// #1499: the same sheet from the victory and « Ton bilan », beside the drawing. No sheet, no button.
function attachRevealSheet(constellationId){
 const host=document.getElementById('skyRevealCanvas');host.querySelector('.reveal-sheet')?.remove();
 const entry=CONTENT_CONSTELLATIONS.find(item=>item.id===constellationId),button=entry?constellationSheetButton(entry):null;
 if(!button)return;
 button.classList.add('reveal-sheet');button.textContent=t('results.sheet');host.append(button);
}
function ensureV2Sky(){
 if(v2Sky)return v2Sky;
 // #1101: personal quest places, one bounded read per constellation (5 min cache, never
 // per row); missing server function or offline = empty places, nothing invented.
 const placesCache=new Map();let placesUnavailable=false;
 invalidateRevisedQuestStats=id=>placesCache.delete(rankingContext().owner+':'+id);
 const questPlaces=constellationId=>{
  const {owner,client,qa}=rankingContext();
  if(!owner||!client||placesUnavailable||qa||navigator.onLine===false||!constellationId)return null;
  const key=owner+':'+constellationId,hit=placesCache.get(key);
  if(hit&&(hit.pending||Date.now()-hit.at<300000))return hit;
  const entry={at:Date.now(),pending:true,places:hit?.places??null,records:hit?.records??null};placesCache.set(key,entry);
  const args={p_constellation:constellationId};
  const revised=canonicalQuestList().some(q=>q.constellationId===constellationId&&inheritsQuestRecord(q));
  const read=async()=>{
   if(revised){
    const {data,error}=await client.rpc('lumen_my_revised_quest_stats',args);
    if(!error&&data?.places&&data?.records)return {data:data.places,records:data.records};
    if(error&&error.code!=='PGRST202'&&error.code!=='42883')return {error};
   }
   return client.rpc('lumen_my_quest_places',args);
  };
  read().then(({data,error,records}={})=>{
   entry.pending=false;
   if(error){if(error.code==='PGRST202'||error.code==='42883')placesUnavailable=true;return}
   if(rankingContext().owner!==owner||!data||typeof data!=='object'||Array.isArray(data))return;
   entry.places=data;entry.records=records??null;if(v2Sky?.activeConstellation()===constellationId)v2Sky.render();
  }).catch(()=>{entry.pending=false});
  return entry;
 };
 const v2SkyModel=()=>mapCatalogueOverride||playerMapModel();
 // #1241: « Bienvenue dans Mon ciel » points at the real quest 1 (then quest 2 once).
 v2Sky=createV2Sky({document,t,getModel:v2SkyModel,getProgress:()=>lumenProgress,
  accountBanner:skyAccountBanner,
 adventureRank:id=>v2AdventurePosition.load(id),onRender:()=>v2Shell.render(),
 // #1315: the constellation's own rank and ranking (#974 totals, same eligibility).
 constellationRank:id=>v2ConstellationPosition.load(id),
 chapterRank:id=>v2ChapterPosition.load(id),
 onChapterRanking:(chapter,origin)=>groupRanking?.open({chapterId:chapter.id,chapterName:chapter.name,origin}),
 onConstellationRanking:(entry,origin)=>groupRanking?.open({constellationId:entry.id,constellationName:skyNavigation.displayName(entry),origin}),
 chapterComplete:chapterId=>!!chapterReplayModel(chapterId),onChapterReplay:replayChapterTransition,
 onRanking:(pack,origin)=>ensureV2Competition().open({mode:'rankings',adventureId:pack.id,origin}),
 getSelectedConstellationId:()=>skyNavigation.selectedConstellation()?.id,
 getSelectedPackId:()=>{
  const next=nextCanonicalQuest(lumenProgress.solved,lumenProgress.canonicalQuestState,adventureAccessEntitlements(),lumenProgress,attemptEngine.snapshot());
  return next.status==='ready'?next.quest.packId:skySelection(v2SkyModel(),{},currentQuestPosition()).adventure?.id??null;
 },
 questsOf:entry=>canonicalConstellationQuests(entry.id),
 packQuests:pack=>canonicalPackQuests(pack.id),
 unlocked:(entry,pack)=>!!pack.accessible&&canonicalQuestList().some(q=>q.constellationId===entry.id&&(mapQuestAccess(q).status==='ready'||questIsCompleted(lumenProgress,q.id))),
 displayName:entry=>skyNavigation.displayName(entry),
 onConstellation:entry=>skyNavigation.open({detail:true,constellationId:entry.id}),
 onLocked:(pack,origin,source='v2_sky')=>skyNavigation.showLocked(pack,origin,source),
 // #1240: a locked adventure is shown in place under a « Découvrir Premium » banner;
 // the banner (never the browsing itself) opens the shop dialog.
 lockedBanner:()=>premiumOfferAvailable()&&!commerce.state.premium?t('premium.discover'):t('v2.lockedOffer'),
 premiumBanner:()=>premiumOfferAvailable()&&!commerce.state.premium?t('premium.discover'):null,
 onPremium:origin=>skyNavigation.showPremiumOffer(origin,'locked_adventure'),
 // V2 detail (#1081): rows read the V1 access decision, lock reason and official record;
 // playing or reviewing a quest clicks the V1 card, so its holds and guards still apply.
 questInfo:quest=>{const access=skyQuestAccess(quest),solved=questIsCompleted(lumenProgress,quest.id);
  const localBest=questRecordTime(questPerformanceRecord(quest,lumenProgress),quest)
   ??officialRecordTime(lumenProgress.canonicalQuestState?.[quest.id],quest.gridRevision??0);
  const remoteTimes=solved&&inheritsQuestRecord(quest)?questPlaces(quest.constellationId)?.records?.[quest.id]:null;
  const remoteBest=remoteTimes?questRecordTime({officialTimes:remoteTimes},quest):undefined;
  const best=Number.isFinite(remoteBest)?Math.min(localBest??Infinity,remoteBest):localBest;
  const available=access.status==='ready';
  return {state:solved?'solved':available?'ready':'locked',
   lockReason:solved?'':canonicalQuestLockReason(quest,access),time:solved&&Number.isFinite(best)?formatDuration(best):null,
   // #537: a completed quest held while the account synchronises (same V1 guard and reason).
   held:solved&&access.status==='sync-required',
   heldReason:solved&&access.status==='sync-required'?canonicalQuestLockReason(quest,access):'',
   // #1122: minutes left before a replay can qualify again (0 when it already can).
   // #1337: also on a quest abandoned before its first victory.
   cooldownMinutes:solved||available?Math.ceil(questPauseRemaining(quest)/60000):0,
   // #1284: the exact time left, so Mon ciel removes the hourglass when it ends.
   cooldownMs:solved||available?questPauseRemaining(quest):0,
   // #1315: an attempt of this quest is in progress (« Reprendre » on its own circle).
   resume:!socialChallenge&&!!liveAbandonableAttempt()&&activeQuest()?.id===quest.id}},
 questRank:quest=>{const place=questPlaces(quest.constellationId)?.places?.[quest.id];return Number.isInteger(place)?place:null},
 onQuest:(quest,entry)=>{
  leaveSkyGuideFor(quest);
  if(skyNavigation.selectedConstellation()?.id!==entry.id)skyNavigation.open({detail:true,constellationId:entry.id});
  document.querySelector('#puzzleGrid [data-quest-id="'+CSS.escape(quest.id)+'"]')?.click();
 },
 factButton:constellationSheetButton,
 guide:currentSkyGuide,
 renderGuide:guide=>renderSkyGuide(document,t,guide,{onDismiss:dismissSkyGuide}),
 // « Badges ⓘ » opens the existing rules panel; closing it returns focus to that button.
 onBadgeRules:origin=>openBadgeRules(origin)});
 // #1266: the drawings of chapters III to X arrive one chapter at a time; the sky shown
 // when they land is drawn again, where the player was.
 // #1266: figures of a chapter arrive after the step that entered it; the redraw keeps the
 // scroll position and gives keyboard focus back to the same control (arrow, card, quest).
 expansionFigures.subscribe(()=>{if(v2Sky.root.hidden)return;const top=v2Sky.root.scrollTop,active=document.activeElement,
  attr=v2Sky.root.contains(active)?['data-v2-constellation-step','data-constellation-id','data-quest-id','data-adventure'].find(name=>active.hasAttribute(name)):null,
  key=attr?'['+attr+'="'+CSS.escape(active.getAttribute(attr))+'"]':null;
  v2Sky.render();v2Sky.root.scrollTop=top;
  if(key&&!v2Sky.root.contains(document.activeElement))v2Sky.root.querySelector(key+':not(:disabled)')?.focus({preventScroll:true})});
 return v2Sky;
}
// #1241: inline Mon ciel help. Local device marker only (never progress, rewards or cloud).
let skyGuideReplay=false;
function skyGuideKey(){return qaKey(SKY_GUIDE_KEY)}
// The next quest to play: the first one, in campaign order, not yet completed. Only
// pointed at when its button is open in Mon ciel (same rule as questInfo: a guest's
// quest 7 opens the account offer); its number is the one on its button.
function skyGuideTarget(quests){
 const quest=quests.find(q=>!questIsCompleted(lumenProgress,q.id));
 if(!quest||skyQuestAccess(quest).status!=='ready')return null;
 const number=canonicalConstellationQuests(quest.constellationId).findIndex(q=>q.id===quest.id)+1;
 return number>0?{id:quest.id,constellationId:quest.constellationId,number}:null;
}
function currentSkyGuide(){
 if(!v2Shell?.active?.())return null;
 const quests=canonicalQuestList(),first=quests[0];if(!first)return null;
 const second=quests.find(q=>q!==first&&q.constellationId===first.constellationId)??null;
 const stored=readSkyGuide(localStorage,skyGuideKey());
 const guide=skyGuideModel({stored,replay:skyGuideReplay,
  known:skyKnownAtBoot||!!lumenProgress?.badgesHintSeen,
  accountPending:authSessionPending||(!!lumenUser&&!cloudProfileReady),
  first,second,target:skyGuideTarget(quests),solved:q=>questIsCompleted(lumenProgress,q.id)});
 // Shown once: it now waits for a choice and survives a reload, also as the swipe hint
 // of Mon ciel is marked seen on this first visit.
 if(guide?.kind==='welcome'&&!guide.replay&&!stored&&!document.getElementById('mapModal')?.hidden)writeSkyGuide(localStorage,'seen',skyGuideKey());
 return guide;
}
// The badges hint waits until the discovery of Mon ciel is over: never with the help,
// nor in the same visit once it is closed.
let skyGuideClosedThisVisit=false;
function dismissSkyGuide(guide){
 if(guide?.replay)skyGuideReplay=false;
 else writeSkyGuide(localStorage,guide?.kind==='next'?'done':'skipped',skyGuideKey());
 skyGuideClosedThisVisit=true;
 v2Sky?.render();
 (document.querySelector('#v2Sky .v2-quest-row[data-quest-id="'+CSS.escape(guide?.questId||'')+'"]')??document.querySelector('#v2Sky .v2-quest-row'))?.focus({preventScroll:true});
}
// Launching the pointed quest ends the help: quest 1 opens the follow-up, quest 2 closes it.
function leaveSkyGuideFor(quest){
 const guide=currentSkyGuide();if(!guide||guide.questId!==quest?.id)return;
 if(guide.replay){skyGuideReplay=false;return}
 writeSkyGuide(localStorage,guide.kind==='welcome'?'started':'done',skyGuideKey());
}
// The Jouer tab opens the pointed quest too: a welcome already seen then ends the same
// way. Before the first visit of Mon ciel nothing is stored: the welcome waits for it.
function leaveSkyGuideForPlay(){
 const guide=currentSkyGuide();
 if(guide?.kind==='welcome'&&!guide.replay&&!socialChallenge&&!replayMode&&activeQuest()?.id===guide.questId&&readSkyGuide(localStorage,skyGuideKey())==='seen')writeSkyGuide(localStorage,'started',skyGuideKey());
}
// Owner's test (11 December 2026): the replay goes to the quest it names. Mon ciel opens
// on the chapter, the adventure and the constellation of the next quest to play, wherever
// the player was looking, and its real button is highlighted. Navigation only: no board
// is opened, no attempt is created and the clock does not start.
function replaySkyGuide(){
 const first=canonicalQuestList()[0];if(!first||!v2Shell?.active?.())return false;
 skyGuideReplay=true;
 v2Shell.go.sky();
 const guide=currentSkyGuide(),sky=ensureV2Sky();
 if(!guide?.replay||!sky?.focusGuide(guide.constellationId)){skyGuideReplay=false;sky?.render();return false}
 requestAnimationFrame(()=>{
  document.getElementById('v2SkyGuide')?.scrollIntoView?.({block:'nearest'});
  const row=document.querySelector('#v2Sky .v2-quest-row.is-guided');
  row?.scrollIntoView?.({block:'nearest'});row?.focus({preventScroll:true});
 });
 return true;
}
function starDisplayName(p,i){return p.stars&&p.stars[i]?p.stars[i]:t('map.star',{number:i+1})}

// All catalogue constellations use canonical reward totals and the licensed atlas.
// Each completed canonical quest awards one star; this is display-only progress.
function renderCanonicalSky(entry){
 const el=document.getElementById("skyCard");if(!el)return;
 const quests=canonicalConstellationQuests(entry.id);
 const lit=quests.filter(q=>questIsCompleted(lumenProgress,q.id)).length,total=quests.length;
 el.replaceChildren();
 const head=document.createElement("div");head.className="sky-head";
 const name=document.createElement("span");name.className="sky-name";name.textContent=skyNavigation.displayName?.(entry)??entry.label;
 const count=document.createElement("span");count.textContent=t('map.starCount',{lit,total});
 const label=document.createElement("div");label.className="sky-fact-label";label.append(name);
 const factButton=skyNavigation.createFactButton(entry);
 if(factButton)label.append(factButton);
 head.append(label,count);el.appendChild(head);
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.classList.add("sky-svg");svg.setAttribute("viewBox","0 0 290 115");
 svg.innerHTML=milkyWaySvg(entry.id,constellationMastery(entry).ratio,[0,0,290,115],takeMasteryPulse(entry))+astronomicalPrimarySvg(entry,lit,total);el.appendChild(svg);
 const note=document.createElement("div");note.className="sky-note";
 note.textContent=lit===total?"Constellation compl\u00e9t\u00e9e":lit?"Constellation en cours":"Constellation \u00e0 d\u00e9couvrir";
 const heldReplay=quests.find(q=>q.legacyIndex===null&&questIsCompleted(lumenProgress,q.id)&&!canonicalQuestAvailable(q));
 if(heldReplay)note.textContent+=' · Quêtes terminées conservées. '+canonicalQuestLockReason(heldReplay)+'.';
 el.appendChild(note);
}

function renderSky(index=mapConstellation){const entry=CONTENT_CONSTELLATIONS[index];if(entry)return renderCanonicalSky(entry);let el=document.getElementById("skyCard");if(!el)return;index=Math.max(0,Math.min(index,CONSTELLATIONS.length-1));let c=astronomicalDisplayShape(CONSTELLATIONS[index]),lit=constellationLitAt(index),p={index,...c,lit},active=index===constellationProgress().index,lines=p.edges.map(e=>'<line class="sky-line '+(e[0]<lit&&e[1]<lit?'on':'')+'" x1="'+p.pts[e[0]][0]+'" y1="'+p.pts[e[0]][1]+'" x2="'+p.pts[e[1]][0]+'" y2="'+p.pts[e[1]][1]+'"/>').join(""),stars=p.pts.map((v,i)=>'<g><circle class="sky-star '+(i<lit?'on':'')+'" cx="'+v[0]+'" cy="'+v[1]+'" r="'+(i<lit?4:3)+'"/>'+(i<lit?'<text class="sky-label" x="'+(v[0]+6)+'" y="'+(v[1]-5)+'">'+starDisplayName(p,i)+'</text>':'')+'</g>').join("");el.innerHTML='<div class="sky-head"><span class="sky-name">'+p.name+'</span><span>'+lit+' / '+p.count+' étoiles</span></div><svg class="sky-svg" viewBox="0 0 290 115">'+(astronomicalPrimarySvg({id:CONTENT_CONSTELLATIONS[index]?.id},lit,p.count)||lines+stars)+'</svg><div class="sky-note">'+(active?"Constellation active":lit===p.count?"Constellation complétée":lit===0?"Constellation à découvrir":"Constellation en cours")+'</div>'}

function celebrateConstellationReveal(){
 const o=document.getElementById("skyReveal"),card=o?.querySelector(".sky-reveal-card");if(!o||!card)return;
 o.classList.add("complete-celebration");
 const bravo=document.createElement("div");bravo.className="sky-bravo";bravo.textContent=t('victory.bravo');card.insertBefore(bravo,document.getElementById("skyRevealTitle"));
 for(let i=0;i<28;i++){const s=document.createElement("span");s.className="sky-spark";s.textContent=i%3?"✦":"★";s.style.left=(8+(i*31)%84)+"vw";s.style.top=(28+(i*17)%55)+"vh";s.style.animationDelay=((i%8)*.08)+"s";document.body.appendChild(s);setTimeout(()=>s.remove(),2500)}
 setTimeout(()=>o.classList.remove("complete-celebration"),3800);
}
// #1317: what the four badges reward, once, with the very first victory. The confirmation of an
// offline victory redraws the same screen: the text stays for that victory.
let badgesIntroShown=false;
function renderBadgesIntro(first){
 if(first&&!onboardingPreferences.seen('badges')){onboardingPreferences.markSeen('badges');badgesIntroShown=true}
 const intro=document.getElementById('skyRevealBadgesIntro');
 intro.hidden=!(first&&badgesIntroShown);
 if(!intro.hidden)document.getElementById('skyRevealBadgesIntroCopy').textContent=t('victory.badgesIntro',{seconds:speedTargetSeconds(0)});
}
function showSkyReveal(beforeEarned=null,checkpoint=null,canonical=null){
 if(typeof performanceSampler!=='undefined'&&!canonical?.pending)performanceSampler.victory();
 // #682 (I): a pending local victory and its later confirmation share this one
 // surface. The confirmation updates it in place: no intro replay, no restart.
 const syncPending=!!canonical?.pending,arrived=!syncPending&&takeMasteryArrival(activeQuest()?.id),upgrading=!syncPending&&!!canonical?.quest&&pendingRevealOpen(canonical.quest.id);
 closeQuestReview();
 celestialCelebration.clear();
 const shareResult=document.getElementById("skyRevealShareResult");
 shareResult.hidden=true;shareResult.onclick=null;
 for(const id of ['skyRevealTime','skyRevealRewards','skyRevealFeedback'])document.getElementById(id).hidden=false;
 const filteredEnd=inBadgeJourney()&&!nextBadgeJourneyQuest();
 document.getElementById('skyRevealNext').textContent=t(filteredEnd?'results.mySky':'victory.next');document.getElementById('skyRevealSky').textContent=t('results.mySky');document.getElementById('skyRevealRetry').textContent=t('results.replay');document.getElementById('skyRevealShare').textContent=t('victory.challenge');
 const after=skyStarsEarned(),crossed=beforeEarned!==null&&after>beforeEarned;
 const playedQuest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 if(!canonical&&playedQuest)canonical={quest:playedQuest,newlyCompleted:crossed};
 const completed=[];
 if(crossed){let total=0;for(let i=0;i<CONSTELLATIONS.length;i++){total+=CONSTELLATIONS[i].count;if(beforeEarned<total&&after>=total)completed.push(i)}}
 const completedIndex=completed.length?completed[completed.length-1]:-1;
 const canonicalEntry=canonical?CONTENT_CONSTELLATIONS.find(entry=>entry.id===canonical.quest.constellationId):null;
 const canonicalQuests=canonical?canonicalConstellationQuests(canonical.quest.constellationId):[];
 const canonicalCompleted=canonicalQuests.filter(quest=>questIsCompleted(lumenProgress,quest.id)).length;
 // The awaited star is drawn but labelled as pending; nothing is credited.
 const pendingStar=syncPending&&canonical.newlyCompleted&&canonicalCompleted<canonicalQuests.length?1:0;
 const canonicalLit=canonicalCompleted+pendingStar;
 const p=canonical?{name:constellationDisplayName(canonical.quest.constellationId,t,canonicalEntry?.label||canonical.quest.constellationId),lit:canonicalLit,count:canonicalQuests.length,edges:[],pts:[]}:completedIndex>=0?{index:completedIndex,...CONSTELLATIONS[completedIndex],lit:CONSTELLATIONS[completedIndex].count}:checkpoint?{index:checkpoint.index,...CONSTELLATIONS[checkpoint.index],lit:checkpoint.lit}:constellationProgress();
 const idx=Math.max(0,p.lit-1),canvas=document.getElementById("skyRevealCanvas"),o=document.getElementById("skyReveal"),k=document.getElementById("skyRevealKicker"),title=document.getElementById("skyRevealTitle");
 const newlyCompleted=canonical?canonical.newlyCompleted:crossed;
 // From the confirmed progress only: a pending victory never turns the drawing gold.
 const gold=canonical?masteryDrawing(constellationMastery({id:canonical.quest.constellationId}),{arrived,still:upgrading}):null;
 const constellationCompleted=canonical?newlyCompleted&&p.lit===p.count&&!syncPending:completedIndex>=0;
 if(syncPending){
   k.textContent=t('victory.solved');
   title.textContent=p.name;
   document.getElementById("skyRevealName").textContent=t('victory.localPending');
 }else if(constellationCompleted){
   k.textContent=t('victory.constellationDone');
   title.textContent="✦ "+p.name.replace(" · Grand Chariot","");
   document.getElementById("skyRevealName").textContent=t(completedIndex<CONSTELLATIONS.length-1?'victory.nextConstellation':'victory.skyRevealed');
 }else if(checkpoint){
   k.textContent=t(checkpoint.stage===1?'victory.takingShape':'victory.almost');
   title.textContent="✦ "+p.name.replace(" · Grand Chariot","");
   const remaining=p.count-p.lit;
   document.getElementById("skyRevealName").textContent=checkpoint.stage===1?t('victory.shapeCopy'):t('victory.remaining',{count:remaining});
 }else if(!newlyCompleted){
   k.textContent=t('victory.questDone');
   title.textContent=p.name;
   document.getElementById("skyRevealName").textContent=t(gold?'v2.constellationMastered':'victory.badges');
 }else{
   k.textContent=t('victory.newStar');
   title.textContent=t('victory.newStarTitle');
   document.getElementById("skyRevealName").textContent=starDisplayName(p,idx)+" · "+p.name;
 }
 let lines=p.edges.map(e=>{let on=e[0]<p.lit&&e[1]<p.lit,newLine=on&&(e[0]===idx||e[1]===idx);return '<line class="sky-line '+(on?'on ':'')+(newLine?'new-line':'')+'" x1="'+p.pts[e[0]][0]+'" y1="'+p.pts[e[0]][1]+'" x2="'+p.pts[e[1]][0]+'" y2="'+p.pts[e[1]][1]+'"/>'}).join("");
 let stars=p.pts.map((v,i)=>'<circle class="sky-star '+(i<p.lit?'on ':'')+(i===idx&&newlyCompleted?'new-star':'')+'" cx="'+v[0]+'" cy="'+v[1]+'" r="'+(i===idx?6:i<p.lit?4:3)+'"/>').join("");
 canvas.innerHTML='<svg class="sky-reveal-svg" viewBox="0 0 290 115">'+(astronomicalPrimarySvg({id:canonical?.quest.constellationId||CONTENT_CONSTELLATIONS[p.index]?.id},p.lit,p.count,newlyCompleted&&!upgrading?Math.max(0,p.lit-(canonical?1:after-beforeEarned)):p.lit)||lines+stars)+'</svg><div class="sky-reveal-progress">'+escapeSocialHtml(t('victory.progress',{lit:p.lit,count:p.count})+(pendingStar?' · '+t('victory.progressPending'):''))+'</div>';gildDrawing(canvas.querySelector('svg'),gold);o.hidden=false;
 if(canonical?.quest.ordinal===1&&newlyCompleted)document.getElementById('skyRevealName').textContent=document.getElementById('successSub').textContent;
 renderBadgesIntro(canonical?.quest.ordinal===1&&newlyCompleted&&!socialChallenge&&!learningReplayActive());
 const result=document.getElementById("skyRevealResults"),continueButton=document.getElementById("skyRevealContinue");
 const victory=document.getElementById("successOverlay");
 const isNormalVictory=!!victory&&!document.getElementById("successNew")?.hidden&&!document.getElementById("successRetry")?.hidden;
 if(result&&continueButton){
  result.hidden=!isNormalVictory;
  continueButton.hidden=isNormalVictory;
  if(isNormalVictory){
   setVictoryTime(document.getElementById("successTime")?.textContent||"");
   const record=document.getElementById('successRecord'),revealRecord=document.getElementById('skyRevealRecord');
   if(revealRecord){revealRecord.textContent=record?.textContent||'';revealRecord.hidden=record?.hidden!==false;revealRecord.classList.toggle('personal-record-new',!!record?.classList.contains('personal-record-new'))}
   const slots=rewardSlots(lastRewardState||{},t);renderVictoryRewards(slots);renderVictoryAttempt(lastRewardState);
   if(!syncPending&&playedQuest&&canonicalEntry&&!socialChallenge&&!learningReplayActive()){
    const sharedVictory={
     ordinal:playedQuest.ordinal,catalogueTotal:canonicalQuestList().length,constellation:canonicalEntry.label,
     constellationId:canonicalEntry.id,lit:p.lit,count:p.count,adventure:adventureDisplayName(CONTENT_PACKS.find(pack=>pack.id===playedQuest.packId),t)||'',
     time:document.getElementById("successTime").textContent,
     badges:slots.filter(slot=>slot.key!=="star"&&slot.state==="new").map(slot=>slot.label)
    };
    // #932: ordinary quests keep « Défier »; « Partager ma réussite » is reserved
    // for the victory that completes or fully masters an Adventure.
    const achievement=adventureShareAchievement(playedQuest,{newlyCompleted,slots});
    if(achievement){
     const pack=CONTENT_PACKS.find(entry=>entry.id===playedQuest.packId);
     shareResult.hidden=false;
     shareResult.onclick=()=>lumenShare.result({...sharedVictory,milestone:achievement,constellations:pack?.constellationIds?.length||0,quests:canonicalScopeProgress(lumenProgress,{packId:playedQuest.packId}).total},shareResult);
    }
   }
   const rankingExpected=!(socialChallenge||learningReplayActive()||qaActive||!lumenUser);
   document.getElementById('skyRevealPerformance')?.classList.toggle('victory-performance-ranked',rankingExpected);
   const rankTile=document.getElementById('skyRevealRank');if(rankTile){rankTile.hidden=!rankingExpected;rankTile.className='victory-rank victory-rank-pending';rankTile.textContent=rankingExpected?(t(syncPending?'ranking.afterConfirmation':'ranking.shortLoading')):''}
   // No rank, podium or rank reward before the server confirms the victory.
   if(syncPending)renderPendingSyncStatus();else document.getElementById('skyRevealSync')?.remove();
   victoryFacts={questId:activeQuest().id,newRecord:!!record?.classList.contains('personal-record-new'),remarkableBadges:remarkableRewards(slots),constellationCompleted};
   const reason=document.getElementById('successChallengeReason'),revealReason=document.getElementById('skyRevealChallengeReason');
   revealReason.textContent=reason.textContent;revealReason.hidden=reason.hidden;
   const feedback=document.getElementById("skyRevealFeedback");
   feedback.replaceChildren();
   const source=null; // Keep the shared celebration compact; no difficulty survey.
   if(source&&!source.hidden){
    const copy=source.cloneNode(true);copy.removeAttribute("id");
    copy.querySelectorAll("button[data-rating]").forEach(b=>b.onclick=()=>source.querySelector('button[data-rating="'+b.dataset.rating+'"]')?.click());
    feedback.appendChild(copy);
   }
   for(const [target,sourceId] of [["skyRevealNext","successNew"],["skyRevealSky","successSky"],["skyRevealShare","successShare"],["skyRevealRetry","successRetry"]]){
    const button=document.getElementById(target),original=document.getElementById(sourceId);
    button.hidden=!!original?.hidden||(target==="skyRevealSky"&&filteredEnd);
    button.disabled=!!original?.disabled;button.title=original?.title||'';
    button.classList.toggle('remarkable',!!original?.classList.contains('remarkable'));
    button.onclick=()=>{if(target==="skyRevealShare"){original?.click();return}if(target==="skyRevealNext"&&adventurePending){const completed=adventurePending;adventurePending=null;closeUnifiedSkyReveal();original?.click();openJourneyMap();skyNavigation.showCompletion(completed);return}if(closeUnifiedSkyReveal())return;original?.click()};
   }
   // Pending: the same row stays in place; replay and challenge wait for the ACK.
   if(syncPending)for(const id of ['skyRevealShare','skyRevealRetry']){const button=document.getElementById(id);button.disabled=true;button.title=t('results.victory.pendingShare')}
  }
 }
 if(!isNormalVictory)victoryFacts={questId:playedQuest?.id??null,newRecord:false,remarkableBadges:false,constellationCompleted};
 // Completion is presented once here, never as a second popup after Next.
 adventurePending=null;endgamePending=false;
 try{
  // The last quest completed and mastered at once: the awakened drawing is gold too.
  if(showCelestialVictory()&&gold&&o.dataset.celestial==='constellation'){
   gildDrawing(canvas.querySelector('svg'),gold);k.textContent=t('v2.constellationMastered');
  }
 }catch(error){celestialCelebration.clear();celestialPending=null;console.warn('Celestial presentation unavailable',error)}
 o.classList.remove('victory-ranking-reveal');
 if(syncPending){o.dataset.sync='pending';o.dataset.syncQuest=canonical.quest.id}else{delete o.dataset.sync;delete o.dataset.syncQuest}
 if(upgrading)victoryCelebration.amplify(celebrationLevel(victoryFacts).level);
 else if(isNormalVictory||constellationCompleted)victoryCelebration.start(celebrationLevel(victoryFacts));
 // #1369: one more finished quest for the Play review rule (once per attempt).
 victoryCelebrationOver=false;
 if(isNormalVictory&&!upgrading)storeReview?.questCompleted(attemptEngine.snapshot()?.attemptId);
 if(isNormalVictory&&syncPending)victoryPresentation.start(()=>{});
 else if(isNormalVictory){
  const wonQuest=activeQuest().id,wonOwner=lumenUser?.id,wonClient=lumenSupabase,wonAttempt=attemptEngine.snapshot()?.attemptId;
  victoryPresentation.start(()=>{if(!o.hidden&&activeQuest().id===wonQuest&&lumenUser?.id===wonOwner&&lumenSupabase===wonClient&&attemptEngine.snapshot()?.attemptId===wonAttempt)o.classList.remove('victory-ranking-reveal')});
  o.classList.add('victory-ranking-reveal');showRanking();
 }
 attachRevealSheet(canonical?.quest.constellationId||CONTENT_CONSTELLATIONS[p.index]?.id);
}
function closeUnifiedSkyReveal(){
 clearWinStar();clearChallengeInvite();clearFriendsShare();victoryCelebrationOver=false;
 victoryPresentation.clear();
 victoryCelebration.clear();victoryFacts=null;
 celestialCelebration.clear();
 syncPresentation.celebration(false);
 const o=document.getElementById("skyReveal");
 o.hidden=true;o.classList.remove("complete-celebration");
 delete o.dataset.sync;delete o.dataset.syncQuest;document.getElementById('skyRevealSync')?.remove();
 o.querySelectorAll(".sky-bravo").forEach(x=>x.remove());
 document.querySelectorAll(".sky-spark").forEach(x=>x.remove());
 if(adventurePending){const completed=adventurePending;adventurePending=null;hideSuccess();openJourneyMap();skyNavigation.showCompletion(completed);return true}
 // #1175: with a following chapter in the map, its announcement replaces « all available content finished ».
 if(endgamePending&&maybeShowChapterTransition((canonicalActiveQuest??canonicalQuestForLegacy(levelIndex))?.constellationId??null)){endgamePending=false;return true}
 if(endgamePending){endgamePending=false;showEndgameCelebration();return true}
 return false;
}
// #695: read-only review of a completed quest on the shared victory surface.
// Same final layout as a victory, without effects; nothing is written.
let questReview=null;
function reviewQuestAvailable(quest){return celestialQuestAvailable(quest)}
function canBrowseQuestReview(host){
 return !host.hidden&&!host.dataset.sync&&host.dataset.victoryPhase==='combined'&&!socialChallenge;
}
function navigateQuestReview(direction){
 const host=document.getElementById('skyReveal');
 if(!canBrowseQuestReview(host))return false;
 const current=questReview?.quest??canonicalQuestById(victoryFacts?.questId);
 if(!current||(questReview&&questReview.owner!==(lumenUser?.id??null)))return false;
 const competitionReturn=questReview?.competitionReturn??null;
 const target=reviewNeighbour(canonicalQuestList(),current.id,direction,q=>reviewQuestAvailable(q)&&(!competitionReturn||questIsCompleted(lumenProgress,q.id)));
 return !!target&&openQuestReview(target,{competitionReturn,filtered:questReview?.filtered??inBadgeJourney()});
}
bindReviewNavigation(document.getElementById('skyReveal'),{
 active:()=>canBrowseQuestReview(document.getElementById('skyReveal')),
 navigate:navigateQuestReview
});
// Performance block of the shared victory surface filled from saved results only:
// best time, saved badges and this quest's board (#695 review, #705 preview).
// Every caller owns the whole block, never a previous screen's leftovers.
// #932: from the confirmed progression only. Mastered: the Adventure is 100 %
// mastered and this run just earned its quest's Maîtrise. Completed: the
// Adventure is complete and this run is the quest's first completion.
function adventureShareAchievement(quest,{newlyCompleted=false,slots=[]}={}){
 if(!quest?.packId)return null;
 return adventureShareMilestone(canonicalScopeProgress(lumenProgress,{packId:quest.packId}),{newlyCompleted,masteryNew:slots.some(slot=>slot.key==='mastery'&&slot.state==='new')});
}
function shareMilestone(celestial){return celestial==='constellation'?'constellation':/^(adventure|campaign)/.test(celestial||'')?'adventure':null}
function fillSavedPerformance(quest,model){
 document.getElementById('skyRevealBadgesIntro').hidden=true;
 const shareResult=document.getElementById('skyRevealShareResult');
 shareResult.hidden=true;shareResult.onclick=null;
 document.getElementById('skyRevealResults').hidden=false;document.getElementById('skyRevealContinue').hidden=true;
 for(const id of ['skyRevealTime','skyRevealRewards'])document.getElementById(id).hidden=false;
 setVictoryTime(model.time);
 const record=document.getElementById('skyRevealRecord');if(record){record.textContent=model.historicalTime||'';record.hidden=!record.textContent;record.classList.remove('personal-record-new')}
 renderVictoryRewards(model.slots);renderVictoryAttempt(null);
 // #1294: a guest ranked under a temporary nickname reads the same list as an account.
 const rankingExpected=!qaActive&&!!rankingContext().owner;
 document.getElementById('skyRevealPerformance')?.classList.toggle('victory-performance-ranked',rankingExpected);
 const rankTile=document.getElementById('skyRevealRank');if(rankTile){rankTile.hidden=!rankingExpected;rankTile.className='victory-rank victory-rank-pending';rankTile.textContent=rankingExpected?t('ranking.shortLoading'):''}
 victoryFacts={questId:quest.id,review:true,newRecord:false,remarkableBadges:false,constellationCompleted:false};
 const reason=document.getElementById('skyRevealChallengeReason');reason.hidden=true;reason.textContent='';
 document.getElementById('skyRevealFeedback').replaceChildren();
 return rankingExpected;
}
// A sentence (no official time yet) is not a chrono: smaller, wrapped type.
function setVictoryTime(text){
 const time=document.getElementById('skyRevealTime');if(!time)return;
 time.textContent=text;(time.closest('.sky-reveal-time')||time).classList.toggle('victory-time-note',!!text&&!/\d/.test(text));
}
function openQuestReview(quest,{playReview=false,filtered=false,competitionReturn=null}={}){
 if(!quest||!reviewQuestAvailable(quest))return false;
 victoryPresentation.clear();victoryCelebration.clear();celestialCelebration.clear();rankingView.clear();
 const quests=canonicalConstellationQuests(quest.constellationId);
 const entry=CONTENT_CONSTELLATIONS.find(c=>c.id===quest.constellationId);
 const view=readQuestView(quest,lumenProgress,(quest?canonicalConstellationQuests(quest.constellationId):[]),CONTENT_CONSTELLATIONS);
 const completed=questIsCompleted(lumenProgress,quest.id);
 const model=questReviewModel({quest,completed,badges:view.badges,record:questPerformanceRecord(quest,lumenProgress),lit:quests.filter(q=>questIsCompleted(lumenProgress,q.id)).length,count:quests.length,constellationName:entry?skyNavigation.displayName(entry):undefined,format:formatDuration,t});
 questReview={quest,model,owner:lumenUser?.id??null,competitionReturn,filtered};
 const o=document.getElementById('skyReveal');
 document.getElementById('skyRevealKicker').textContent=model.kicker+' · '+(adventureDisplayName(CONTENT_PACKS.find(p=>p.id===quest.packId),t)||'');
 document.getElementById('skyRevealTitle').textContent=model.title;
 document.getElementById('skyRevealName').textContent=model.subtitle;
 document.getElementById('skyRevealCanvas').innerHTML='<svg class="sky-reveal-svg" viewBox="0 0 290 115">'+(astronomicalPrimarySvg({id:quest.constellationId},model.lit,model.count,model.lit)||'')+'</svg><div class="sky-reveal-progress"></div>';
 gildDrawing(document.querySelector('#skyRevealCanvas svg'),masteryDrawing(constellationMastery({id:quest.constellationId}),{still:true}));
 document.querySelector('#skyRevealCanvas .sky-reveal-progress').textContent=t('results.starProgress',{lit:model.lit,total:model.count});attachRevealSheet(quest.constellationId);
 const rankingExpected=fillSavedPerformance(quest,model);
 document.getElementById('skyRevealNext').hidden=true;
 // #1547: a completed quest can be sent as a challenge without playing it again; the time
 // kept is the ranked one the server holds, shown before anything is created.
 const share=document.getElementById('skyRevealShare');
 share.hidden=!completed||qaActive;share.disabled=false;share.title='';share.textContent=t('playerCard.friendTitle');
 share.onclick=()=>void playerCard().open({kind:'review',quest:{id:quest.id,gridRevision:quest.gridRevision??0},origin:share});
 const sky=document.getElementById('skyRevealSky'),retry=document.getElementById('skyRevealRetry');
 sky.hidden=false;sky.disabled=false;sky.textContent=t('results.mySky');sky.classList.remove('remarkable');sky.onclick=()=>{closeQuestReview();hideSuccess();openJourneyMap(false,{constellationId:quest.constellationId})};
 retry.hidden=false;retry.disabled=false;retry.textContent=t(completed?'results.replay':'results.play');retry.classList.remove('remarkable');
 // Same replay entry as before #695, including the badge cooldown dialog.
 retry.onclick=()=>{if(!reviewQuestAvailable(quest))return;if(competitionReturn)v2Rankings?.close();closeQuestReview();if(quest.legacyIndex===null)startCanonicalQuest(quest,{filtered});else if(completed)startReplay(quest.legacyIndex,filtered);else startCelestialQuest(quest,filtered)};
 if(playReview)retry.onclick=()=>{
  if(!reviewQuestAvailable(quest))return;
  closeQuestReview();void openPlayReviewQuest(quest,{replay:true,filtered});
 };
 o.classList.add('celestial-still','quest-review');o.dataset.victoryPhase='combined';o.hidden=false;o.tabIndex=-1;o.focus({preventScroll:true});
 if(competitionReturn){sky.textContent='‹ '+t('v2.compPickOther');sky.onclick=()=>{closeQuestReview();hideSuccess();competitionReturn()}}
 // #1389: the personal record and the ranked place are told apart in review too.
 if(rankingExpected){rankingView.show(quest,null,{review:true,personalBest:personalBestSeconds(quest),readBoard:q=>readCompetitionPage({p_kind:'quest',p_id:q.id,p_grid_revision:q.gridRevision??0,p_scope:'general',p_offset:0,p_limit:13})});rankingView.mount()}
 if(completed)refreshReviewOfficialTime(quest);
 return true;
}
async function refreshReviewOfficialTime(quest){
 const owner=lumenUser?.id,client=lumenSupabase,review=questReview;
 if(qaActive||!owner||!officialTimingSupported(client))return;
 try{const {data,error}=await client.rpc('lumen_get_official_records',{p_quest_id:quest.id,p_grid_revision:quest.gridRevision??0});
  if(error||questReview!==review||lumenUser?.id!==owner||lumenSupabase!==client)return;
  const label=questRecordLabel(data,formatDuration,quest,t);if(label)setVictoryTime(label);
  if(Number.isSafeInteger(quest.previousGridRevision)){
   const historic=questReviewModel({quest,record:data,format:formatDuration,t}).historicalTime;
   const record=document.getElementById('skyRevealRecord');
   if(historic&&record){record.textContent=historic;record.hidden=false}
  }
 }catch{}
}
function closeQuestReview(){
 if(!questReview)return false;
 questReview=null;victoryFacts=null;rankingView.clear();
 const o=document.getElementById('skyReveal');
 o.hidden=true;o.classList.remove('celestial-still','quest-review');delete o.dataset.victoryPhase;
 return true;
}
document.getElementById("skyRevealContinue").onclick=()=>{if(closeUnifiedSkyReveal())return;document.getElementById("successOverlay").classList.add("show")};
function renderXP(){
 const quest=canonicalActiveQuest??canonicalQuestForLegacy(levelIndex);
 const bonus=activeBonusChallenge(),milestone=canonicalQuestMilestone(quest),challenge=localizedChallenge(milestone||bonus);
 const box=document.getElementById("challengeBanner");if(!box)return;
 box.hidden=!challenge;
 if(challenge){const done=bonus&&lumenProgress.stars[bonus.id];document.getElementById("challengeTitle").textContent=challenge.title+(done?" · ★":"");document.getElementById("challengeCopy").textContent=done?t('challenge.bonusDone'):challenge.copy}
}

function refreshJourney(){awards();let sky=constellationProgress(),earned=skyStarsEarned(),completed=CONSTELLATIONS.slice(0,sky.index).length;
document.getElementById("progressFill").style.width=(sky.count?Math.round(sky.lit/sky.count*100):0)+"%";
document.getElementById("progressText").textContent=completed+" constellation"+(completed>1?"s":"")+" découverte"+(completed>1?"s":"");
let ss=document.getElementById("skySummary");if(ss)ss.textContent=sky.name.replace(" · Grand Chariot","")+" · "+sky.lit+"/"+sky.count+" ★";
document.getElementById("journeyTitle").textContent=sky.name.replace(" · Grand Chariot","");
document.getElementById("sectorProgress").textContent=sky.lit+"/"+sky.count+" étoiles · "+earned+"/"+SKY_TARGET+" dans le ciel";
updateHintButton();renderXP();if(!document.getElementById("mapModal").hidden)renderMap();
}

function performanceIcon(type){const icons={autonomy:'<span aria-hidden="true">🧠</span>',speed:'<span aria-hidden="true">⚡</span>',noError:'<span aria-hidden="true">✓</span>',mastery:'<span aria-hidden="true">✦</span>'};return icons[type]||""}
function questPerformanceBadges(quest){
 const view=readQuestView(quest,lumenProgress,quest?canonicalConstellationQuests(quest.constellationId):[],CONTENT_CONSTELLATIONS),earned=view.badges;
 const badges=[{cls:"autonomy",key:"autonomy",label:t('results.autonomy')},{cls:"speed",key:"speed",label:t('results.speed')},{cls:"no-error",key:"noError",label:t('results.noError')},{cls:"mastery",key:"mastery",label:t('results.mastery')}];
 const status="";
  return '<span class="performance-grid" aria-label="Performance">'+badges.map(x=>{const got=!!earned[x.key],label=t(got?'badge.obtained':'badge.missing',{badge:x.label});return '<span class="performance-slot '+x.cls+(got?' earned':'')+'" title="'+label+'" aria-label="'+label+'">'+performanceIcon(x.key)+'</span>'}).join("")+'</span>'+status
}
function performanceBadges(i){return questPerformanceBadges(canonicalQuestForLegacy(i))}
function canonicalPerformanceBadges(questId){
 return questPerformanceBadges(canonicalQuestById(questId)??undefined);
}
function launchReplay(i,filtered=false){if(!questIsAccessible(i))return;leavePendingVictoryForNavigation();if(["COMPLETED","ABANDONED"].includes(attemptEngine.snapshot()?.state))attemptEngine.clear();canonicalActiveQuest=null;levelIndex=i;replayMode=true;document.getElementById("mapModal").hidden=true;document.getElementById("undo").disabled=false;document.getElementById("hint").disabled=false;document.getElementById("autoCross").disabled=false;loadPuzzle(null,filtered);usedHintThisGame=false;refreshJourney()}
function startReplay(i,filtered=false){
 if(!lumenProgress.solved[i])return;
 const remaining=questCooldownRemaining(canonicalQuestForLegacy(i));
 if(!remaining){launchReplay(i,filtered);return}
 showReplayCooldown(canonicalQuestForLegacy(i),()=>launchReplay(i,filtered));
}
function showReplayCooldown(quest,launch){
 const remaining=questCooldownRemaining(quest);
 const modal=document.getElementById("replayCooldownModal");
 if(!modal)return;
 const cancel=document.getElementById("replayCooldownCancel"),play=document.getElementById("replayCooldownPlay");
 const delay=document.getElementById("replayCooldownDelay");
 delay.textContent=remaining?t('badges.replayDelay',{wait:localizedBadgeCooldown(remaining)}):t('badges.replayReady');
 const close=()=>{modal.hidden=true;document.removeEventListener("keydown",onKey);cancel.onclick=null;play.onclick=null};
 const onKey=e=>{if(e.key==="Escape"){e.preventDefault();close()}else if(e.key==="Tab"){const target=e.shiftKey?cancel:play;if(document.activeElement===(e.shiftKey?cancel:play)){e.preventDefault();(e.shiftKey?play:cancel).focus()}}};
 cancel.onclick=()=>{close();
  // #1337: « Retour à Mon ciel » also from a victory or from the board.
  if(document.getElementById("mapModal").hidden)openJourneyMap(false,{constellationId:quest.constellationId});
  document.getElementById("closeMap")?.focus()};
 play.onclick=()=>{close();acceptedPause=questWindowKey(quest);launch()};
 document.addEventListener("keydown",onKey);
 modal.hidden=false;cancel.focus();
}
function updateQuestBadgeCompletion(card,quest){
 card.dataset.badgesComplete=String(!questHasMissingBadges(lumenProgress,quest));
}
// #1084: at most two contextual hints, once per account (intro flags), never over the
// grid, a victory or a dialog; only Mon ciel (detail: badges) or Mon ciel / Jouer home
// with today's challenge still to play (daily). Presentation only.
const V2_HINT_FLAGS={badges:'badgesHintSeen',daily:'dailyHintSeen'};
const v2Hints=createV2Hints({document,t,
 seen:kind=>!!lumenProgress?.[V2_HINT_FLAGS[kind]],
 markSeen:kind=>{if(!lumenProgress||lumenProgress[V2_HINT_FLAGS[kind]])return;lumenProgress[V2_HINT_FLAGS[kind]]=1;saveLumenProgress()}});
let v2HintsQueued=false,v2HintNodes=new WeakSet();
function observeForV2Hints(node,options){if(node&&!v2HintNodes.has(node)){v2HintNodes.add(node);new MutationObserver(syncV2Hints).observe(node,options)}}
function syncV2Hints(){
 // The bar and the V2 sky may be built after boot: observed on first sight.
 observeForV2Hints(document.getElementById('v2Nav'),{subtree:true,attributes:true,attributeFilter:['class']});
 observeForV2Hints(document.getElementById('v2Sky'),{attributes:true,attributeFilter:['data-mode','hidden']});
 if(v2HintsQueued)return;v2HintsQueued=true;
 requestAnimationFrame(()=>{
  v2HintsQueued=false;
  if(!v2Shell.active()){v2Hints.remove();return}
  const map=document.getElementById('mapModal'),sky=document.getElementById('v2Sky'),home=document.getElementById('v2PlayHome');
  const skyShown=!!map&&!map.hidden,homeShown=isV2Visible(home);
  const blocked=[...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].some(node=>node.id!=='mapModal'&&node.id!=='v2PlayHome'&&isV2Visible(node)&&node.getClientRects().length>0);
  const anySolved=solvedCount()>0||Object.values(lumenProgress?.canonicalQuestState||{}).some(q=>q?.solved);
  // #1241: the Mon ciel help is never stacked with another hint, and the badges hint
  // waits for a later visit once the help is closed.
  if(!skyShown)skyGuideClosedThisVisit=false;
  if(skyShown&&(document.getElementById('v2SkyGuide')||skyGuideClosedThisVisit)){v2Hints.remove();return}
  // #1303: nor with the help of « Compléter mon ciel ».
  if(skyShown&&v2Sky?.completing()){v2Hints.remove();return}
  const badgesButton=skyShown&&anySolved&&['detail','compact'].includes(sky?.dataset.mode)?sky.querySelector('.v2-detail-badges'):null;
  const dailyTab=skyShown||homeShown?document.querySelector('#v2Nav [data-v2-tab="rankings"].has-daily'):null;
  v2Hints.sync({badgesButton,dailyTab,blocked});
 });
}
function renderMap(){if(typeof syncV2Hints==="function")Promise.resolve().then(syncV2Hints);
 maybeShowStreakLoss();
 // Refresh the streak from the same live daily state used by its help dialog.
 // Previously this card retained the initial 0 until another daily event fired.
 renderDaily();
 renderPlayReviewStatus();
 skyNavigation.render();
 // #1081 PR 2: guarded so extracted test sandboxes without the V2 shell stay valid.
 if(typeof v2Shell!=='undefined'&&v2Shell.active())ensureV2Sky()?.show(true);else if(typeof v2Sky!=='undefined')v2Sky?.show(false);
 const puzzleGrid=document.getElementById("puzzleGrid");
 puzzleGrid.innerHTML="";let range=mapConstellationRange(mapConstellation)||constellationGridRange(mapConstellation);for(const [offset,i] of range.quests.entries()){let solved=!!lumenProgress.solved[i],current=i===currentQuestPosition()&&questIsAccessible(i),b=document.createElement("button"),pos=offset+1,meta=performanceBadges(i);b.className="puzzle-card"+(solved?" done":"")+(current?" current":"")+(!solved&&!current?" locked":"")+(solved&&badgeCooldownRemaining(lumenProgress.performances?.[i])?" badge-on-cooldown":"");b.innerHTML=solved?meta:(current?'<span class="puzzle-new-icon">✦</span><span class="puzzle-new-label">'+t('map.new')+'</span><span class="puzzle-new-number">'+t('map.quest',{number:pos})+'</span>':'<span class="puzzle-lock-only" aria-hidden="true">🔒</span>');b.title=solved?t('map.replayQuest',{number:pos}):current?t('map.newQuest',{number:pos}):t('map.questStatus',{number:pos,status:t('map.locked')});b.onclick=()=>{if(solved&&questIsAccessible(i)){startReplay(i);return}if(!current)return;canonicalActiveQuest=null;levelIndex=i;replayMode=false;document.getElementById("mapModal").hidden=true;loadPuzzle();refreshJourney()};puzzleGrid.appendChild(b)}
 // Use the same canonical quest collection as the cockpit. Historic range.quests
 // omits inserted grids, which previously left Grande Ourse at only six cards.
 const mappedConstellation=skyNavigation.selectedConstellation()||CONTENT_CONSTELLATIONS[mapConstellation];
 if(mappedConstellation){
  const canonicalCards=canonicalConstellationQuests(mappedConstellation.id);
  if(canonicalCards.length){
   puzzleGrid.replaceChildren();
   for(const [offset,quest] of canonicalCards.entries()){
    const legacy=quest.legacyIndex;
    const solved=legacy!==null?!!lumenProgress.solved?.[legacy]:!!lumenProgress.canonicalQuestState?.[quest.id]?.solved;
    const access=mapQuestAccess(quest),available=access.status==='ready';
    const review=available&&playReviewNavigation.available();
    const resume=review&&hasPlayReviewAttempt(localStorage,attemptEngine.storageKey,lumenUser.id,playReviewAttemptId(quest));
    const button=document.createElement("button");
    button.type="button";
    button.className="puzzle-card"+(solved?" done":"")+(available&&!solved?" current":"")+(!available&&!solved?" locked":"")+(solved&&questCooldownRemaining(quest)?" badge-on-cooldown":"");
    button.dataset.questId=quest.id;
    button.dataset.questNumber=quest.ordinal;
    updateQuestBadgeCompletion(button,quest);
    const lockReason=canonicalQuestLockReason(quest,access);
    // Completion is preserved evidence; a temporary action hold is not a lost win.
    const status=resume?t('map.resumeStatus'):solved?(available?t('map.replayable'):t('map.completedWithReason',{reason:lockReason})):available?t('map.available'):lockReason;
    button.title=t('map.questStatus',{number:quest.ordinal,status});
     button.innerHTML=legacy!==null&&solved?performanceBadges(legacy):solved?canonicalPerformanceBadges(quest.id):available?'<span class="puzzle-new-icon">✦</span><span class="puzzle-new-label">'+(resume?t('map.resume'):t('map.new'))+'</span><span class="puzzle-new-number">' + t('map.quest',{number:quest.ordinal}) + '</span>' :'<span class="puzzle-lock-only" aria-hidden="true">🔒</span>';
     button.setAttribute("aria-label",button.title);
    button.disabled=!available;
    if(available)button.onclick=()=>{
     const filtered=badgeFilterActive();
     if(review){void openPlayReviewQuest(quest,{resume,filtered});return}
     if(!celestialQuestAvailable(quest))return;
     if(solved){openQuestReview(quest,{filtered});return}
     if(legacy===null){startCanonicalQuest(quest,{filtered});return}
     launchUnsolvedQuest(quest,()=>{
      canonicalActiveQuest=null;levelIndex=legacy;replayMode=false;
      document.getElementById("mapModal").hidden=true;loadPuzzle(null,filtered);refreshJourney();
     });
    };
    puzzleGrid.appendChild(button);
   }
  }
 }
 skyNavigation.refreshQuestBadgeFilter();
 if(mappedConstellation&&verifiedAstronomicalFigure(mappedConstellation)){renderCanonicalSky(mappedConstellation);return}
 if(range.generated){const summary=generatedMapSummary(mapConstellation,lumenProgress.solved);const skyCard=document.getElementById("skyCard");if(skyCard&&summary)skyCard.textContent=t('map.summary',{name:summary.name,done:summary.completed,total:summary.total,stars:generatedAdventureRewards(lumenProgress.solved).stars});}else renderSky(mapConstellation)
}
// #1122: re-renders the V2 detail only when a row's hourglass state changed.
function refreshV2CooldownRows(){
 if(!v2Shell.active()||!v2Sky?.activeConstellation())return;
 const changed=[...document.querySelectorAll('#v2Sky .v2-quest-row')].some(row=>{
  const quest=canonicalQuestById(row.dataset.questId);
  return quest&&(row.dataset.state!=='locked'&&questPauseRemaining(quest)>0)!==!!row.querySelector('.v2-quest-cooldown');
 });
 if(changed){const top=v2Sky.root.scrollTop;v2Sky.render();v2Sky.root.scrollTop=top}
}
// #1337: timers may have slept in the background.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.getElementById('mapModal').hidden)refreshV2CooldownRows()});
// Refresh cooldown icons while Mon ciel is visible; no additional gameplay scroll.
let badgeCooldownRefreshTimer=null;
function startBadgeCooldownRefresh(){
 if(badgeCooldownRefreshTimer)clearInterval(badgeCooldownRefreshTimer);
 badgeCooldownRefreshTimer=setInterval(()=>{
  if(document.getElementById("mapModal")?.hidden){clearInterval(badgeCooldownRefreshTimer);badgeCooldownRefreshTimer=null;return}
  const quests=canonicalQuestList();
  document.querySelectorAll("#puzzleGrid .puzzle-card").forEach(card=>{
   const quest=quests.find(q=>q.id===card.dataset.questId);
   if(!quest)return;
   const view=readQuestView(quest,lumenProgress,quests,CONTENT_CONSTELLATIONS);
   updateQuestBadgeCompletion(card,quest);
   if(!view.solved)return;
   card.classList.toggle('badge-on-cooldown',questCooldownRemaining(quest)>0);
   const html=view.legacyIndex===null?canonicalPerformanceBadges(view.id):performanceBadges(view.legacyIndex);
   if(card.innerHTML!==html)card.innerHTML=html;
  });
  skyNavigation.refreshQuestBadgeFilter();
  // #1122: the V2 rows show the same window (hourglass); re-rendered only when it changes.
  if(typeof refreshV2CooldownRows==='function')refreshV2CooldownRows();
 },15000);
}
// #1255: the chapter list sits in the V2 header, or at the top of Mon ciel when the header
// is too narrow to show the chapter name, or covered by the QA banner.
function openJourneyMap(focusSky=false,{detail=false,advanceOnClose=false,questIndex=null,constellationId=null,keepChapterPreview=false}={}){void refreshDailyEntry();
 // #1175: the admin preview of Chapter II ends with the next ordinary opening of Mon ciel.
 if(chapterPreview&&!keepChapterPreview){chapterPreview=false;mapCatalogueOverride=null}
 const explicitIndex=Number.isInteger(questIndex),explicitConstellation=!!constellationId;
 if(playReviewReturn&&!explicitIndex&&playReviewReturn.questId===activeQuest()?.id&&
    playReviewReturn.generation===cloudHydrationGeneration)detail=true;
 if(!constellationId&&!explicitIndex)constellationId=activeQuest()?.constellationId??null;
 const skyQuestIndex=explicitIndex?questIndex:levelIndex;
 mapConstellation=constellationId?CONTENT_CONSTELLATIONS.findIndex(c=>c.id===constellationId):-1;
 if(mapConstellation<0)mapConstellation=CONTENT_CONSTELLATIONS.findIndex(c=>c.questIndices.includes(skyQuestIndex));
 if(mapConstellation<0)mapConstellation=chapterForGrid(skyQuestIndex);
 const modal=document.getElementById("mapModal");modal.hidden=false;
 playReviewNavigation.clear();
 skyNavigation.open({detail,questIndex:skyQuestIndex,constellationId});
 if(typeof v2Shell!=='undefined'&&v2Shell.active())ensureV2Sky()?.enter(skyNavigation.selectedConstellation()?.id??constellationId,{explicit:explicitConstellation||explicitIndex,detail});
 renderMap();startBadgeCooldownRefresh();
 modal.dataset.advanceOnClose=advanceOnClose&&!!lumenProgress.solved[levelIndex]?"1":"";
 const attemptMask=document.getElementById("attemptMask");if(attemptMask)attemptMask.hidden=true;
 document.getElementById("closeMap").focus();
 void refreshPlayReviewMap();
 // #1175: also reaches players who had finished the chapter before the next one existed.
 maybeShowChapterTransition();
 void maybeShowPlayInvitation();
}

const performanceLegend=document.getElementById("performanceLegend"),badgeRulesModal=document.getElementById("badgeRulesModal"),closeBadgeRules=document.getElementById("closeBadgeRules");let badgeRulesReturn=null;function fillBadgeRulesAttempt(summary){const box=document.getElementById('badgeRulesAttempt');if(!box)return;box.hidden=!summary;if(!summary)return;box.dataset.state=!summary.admissible?'not-admissible':summary.mastered?'mastered':'missing';document.getElementById('badgeRulesAttemptList').replaceChildren(...summary.conditions.map(condition=>{const item=document.createElement('li');item.dataset.met=String(condition.met);const mark=document.createElement('span');mark.className='badge-rules-condition-mark';mark.setAttribute('aria-hidden','true');mark.textContent=condition.met?'✓':'✗';const label=document.createElement('span');label.textContent=masteryConditionLabel(condition.key,summary,t);const state=document.createElement('span');state.className='visually-hidden';state.textContent=' : '+t(condition.met?'mastery.met':'mastery.unmet');item.append(mark,label,state);return item}));document.getElementById('badgeRulesAttemptNote').textContent=masteryAttemptNote(summary,t)}
function openBadgeRules(origin,attempt=null){v2Hints?.dismiss('badges');if(badgeRulesModal){fillBadgeRulesAttempt(attempt);badgeRulesReturn=origin instanceof Element?origin:null;badgeRulesModal.hidden=false;closeBadgeRules&&closeBadgeRules.focus()}}function hideBadgeRules(){if(badgeRulesModal){badgeRulesModal.hidden=true;const back=badgeRulesReturn?.isConnected?badgeRulesReturn:performanceLegend;badgeRulesReturn=null;back&&back.focus({preventScroll:true})}}if(performanceLegend){performanceLegend.onclick=openBadgeRules;performanceLegend.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openBadgeRules()}}}if(closeBadgeRules)closeBadgeRules.onclick=hideBadgeRules;if(badgeRulesModal)badgeRulesModal.onclick=e=>{if(e.target===badgeRulesModal)hideBadgeRules()};document.addEventListener("keydown",e=>{if(e.key==="Escape"&&badgeRulesModal&&!badgeRulesModal.hidden)hideBadgeRules()});
function bindOutsideDefault(id,action){
 const o=document.getElementById(id);if(!o)return;
 o.addEventListener("click",e=>{if(e.target!==o)return;e.preventDefault();action()});
}
function dismissInstallLater(){const o=document.getElementById("installOptin");if(!o||o.hidden)return;o.hidden=true;if(playInstall)return;try{localStorage.setItem(qaKey("lumenInstallLater"),String(Date.now()))}catch(_){}trackLumenEvent("pwa_install_later",null,{qa:qaActive})}
function dismissPushLater(){const o=document.getElementById("pushOptin");if(!o||o.hidden)return;o.hidden=true;try{localStorage.setItem("lumenPushChoice","later")}catch(_){}}
function continueSkyReveal(){if(questReview){document.getElementById('skyRevealSky').click();return}document.getElementById("skyRevealContinue")?.click()}
function startQuestFromOverlay(){document.getElementById("questGo")?.click()}
function closeAutonomyOverlay(){finishAutonomyChoice(false);resumeGameClock()}
function closeMapOverlay(){const o=document.getElementById("mapModal");if(!o)return;const advance=o.dataset.advanceOnClose==="1";o.hidden=true;o.dataset.advanceOnClose="";if(advance){advanceToNextPuzzle();return}updateAttemptUI();document.getElementById("openSky").focus()}
function setupOutsideDefaults(){
 const successOverlay=document.getElementById("successOverlay");
 if(successOverlay)successOverlay.addEventListener("click",e=>{if(e.target!==successOverlay)return;e.preventDefault();handleSuccessAdvance()});
 bindOutsideDefault("skyReveal",continueSkyReveal);
 bindOutsideDefault("questStart",startQuestFromOverlay);
 bindOutsideDefault("autonomyOverlay",closeAutonomyOverlay);
 bindOutsideDefault("mapModal",closeMapOverlay);
 bindOutsideDefault("installOptin",dismissInstallLater);
 bindOutsideDefault("accountOptin",dismissAccountOffer);
 bindOutsideDefault("pushOptin",dismissPushLater);
 // badgeRulesModal and feedbackModal already close on their backdrop.
 // Guided explanations and verification corrections deliberately require their explicit action.
 const tutorial=document.getElementById("tutorialOverlay");
 if(tutorial)tutorial.addEventListener("click",e=>{if(e.target!==tutorial)return;let seen=false;try{seen=localStorage.getItem(qaActive?"lumenQaTutorialSeen":"lumenTutorialSeen")==="1"}catch(_){}if(seen)closeTutorial(false)});
}
const endgameBadges=document.getElementById("endgameBadges"),endgameSky=document.getElementById("endgameSky");
if(endgameBadges)endgameBadges.onclick=()=>closeEndgameToSky(false);
if(endgameSky)endgameSky.onclick=()=>closeEndgameToSky(true);
const endgameOverlay=document.getElementById("endgameOverlay");if(endgameOverlay)endgameOverlay.addEventListener("click",e=>{if(e.target===endgameOverlay)closeEndgameToSky(true)});


const openSky=document.getElementById("openSky");if(openSky)openSky.onclick=()=>openJourneyMap(true);
document.getElementById("closeMap").onclick=closeMapOverlay;

const autoCrossUnlockOk=document.getElementById("autoCrossUnlockOk");if(autoCrossUnlockOk)autoCrossUnlockOk.onclick=closeAutoCrossUnlock;
const badgeUnlockOk=document.getElementById("badgeUnlockOk");if(badgeUnlockOk)badgeUnlockOk.onclick=closeBadgeMilestone;
const autonomyTry=document.getElementById("autonomyTry"),autonomyKeep=document.getElementById("autonomyKeep");
if(autonomyTry)autonomyTry.onclick=()=>{finishAutonomyChoice(false);resumeGameClock()};
if(autonomyKeep)autonomyKeep.onclick=()=>{finishAutonomyChoice(true);resumeGameClock()};
// #921: one shared Lumen confirmation for player decisions (created on first use).
let lumenConfirmDialog=null;
function lumenConfirm(){return lumenConfirmDialog??=createLumenDialog(document.getElementById("lumenConfirm"))}
document.getElementById("new").onclick=()=>{
  if(celebrated)return;
  // #921: in-game confirmation instead of the native « lumen.nopuna.fr indique » box.
  // Cancelling keeps the board untouched; the reset applies to the attempt shown now.
  const shownQuest=activeQuest()?.id,shownAttempt=attemptEngine.snapshot()?.attemptId;
  lumenConfirm().open({title:t("board.resetTitle"),copy:t("board.resetCopy"),cancel:t("board.resetKeep"),confirm:t("board.resetYes"),returnFocus:document.getElementById("new"),
   onConfirm:()=>{if(celebrated||activeQuest()?.id!==shownQuest||attemptEngine.snapshot()?.attemptId!==shownAttempt)return;resetBoardMarks()}});
};
// #851 / #36: one rule in every mode. A new run is "Rejouer la quête".
function resetBoardMarks(){
  hideSuccess();
  const resetSnapshot=attemptEngine.snapshot();trackAttemptEvent("attempt_reset",{reason:"manual",reset_index:(Number(resetSnapshot?.resetCount)||0)+1});
  halfRewardShown=false;lastPlacedCount=0;
  state=Array.from({length:n},()=>Array(n).fill(0));hist=[];clearHintDisplay();hintStage=0;hintFocus=null;msg.textContent="";
  if(!socialChallenge){verifyPending=null;updateHintButton();updateVerifyButton()}
  attemptEngine.reset(state);updateBadgeQualificationStatus();
  render();clock();refreshJourney();
}
document.getElementById("learningCoachDismiss").onclick=()=>{learningTip=null;updateScriptedLearning()};
 const learningSkip=document.getElementById("learningSkip");if(learningSkip)learningSkip.onclick=()=>{if(learningReplayActive()&&tutorialCompletedProof())finishLearningReplay();else skipFirstGridGuidance()};
document.addEventListener("click",handleLearningTap,true);
// Start after campaign data are initialized. A deep-linked social challenge resolves its
// server snapshot before the board is created so campaign progression is never mutated.
setupMobileAuth();setupTutorial();setupOutsideDefaults();setupQaMode();setupGameLocaleSetting();
async function bootGame(){
 const loadingDaily=!!document.documentElement.dataset.dailyBoot;
 const intro=document.getElementById('dailyIntro');
 if(loadingDaily){
  // #1034: a device that remembers a played challenge waits for the day's answer before
  // showing the presentation, so that a challenge already played never flashes it.
  let played=false;try{played=!!localStorage.getItem(DAILY_DONE_KEY)}catch{}
  document.getElementById('dailyIntroStatus').textContent=t('daily.load');intro.hidden=played;
  document.getElementById('dailyLeave').onclick=()=>{stripDailyUrl();location.reload()};
 }
 try{
  const daily=await bootstrapDailyChallenge();
  if(loadingDaily&&!daily&&(previewDay||new URL(location.href).searchParams.has('daily')))throw Error();
  if(!daily)await bootstrapSocialChallenge();restoreCanonicalCampaignAttempt();init();void refreshDailyEntry();void retryPendingDaily();refreshJourney();
 }catch(error){
  if(!loadingDaily)throw error;
  document.getElementById('dailyIntroStatus').textContent=t('daily.errorUnavailable');intro.hidden=false;
  return;
 }
 if(loadingDaily){
  if(socialChallenge?.discovery)intro.hidden=true;
  document.querySelector('.app').inert=false;delete document.documentElement.dataset.dailyBoot;
 }
 if(previewDay){
  window.lumenStudioView=view=>{
   if(view==='sky'){leaveDailyToSky();return}
   if(view!=='victory'||!socialChallenge?.discovery||celebrated)return;
   activeQuest().sol.forEach((column,row)=>{state[row][column]=2});
   render();
   if(!celebrated)celebrateSocialChallengeSuccess();
  };
  window.lumenStudioView(new URL(location.href).searchParams.get('studioView'));
  return;
 }
 try{
  const first=canonicalQuestList()[0],entry=CONTENT_CONSTELLATIONS.find(c=>c.id===first.constellationId);
  const figureSvg=astronomicalReferenceSvg(entry);
  if(figureSvg){
   firstWelcome=createFirstWelcome({document,window,figureSvg,t,
    contextKey:()=>JSON.stringify([lumenUser?.id??null,activeQuest().id,attemptEngine.snapshot()?.attemptId]),
    onReplayStart:()=>pauseGameClock(),
    onReturn:({replay,origin})=>{
     updateAttemptUI();
     if(replay){(origin?.isConnected&&!origin.closest('[hidden]')?origin:document.getElementById('mobileAccount'))?.focus();return}
     const target=document.getElementById('learningSkip');
     if(target&&!target.hidden)target.focus();else document.getElementById('attemptMask')?.focus();
    }});
   if(firstWelcomeEligible&&!socialChallenge&&!lumenUser&&activeQuest().id===first.id){
    // #832: an installed app opened on empty storage first asks whether the
    // player already has a sky elsewhere, instead of a silent quest 1.
    const pwaWelcome=pwaFirstOpenEligible({standalone:lumenIsStandalone(),firstVisit:true,signedIn:!!lumenUser,socialChallenge:!!socialChallenge})
     ?createPwaFirstOpen({document,t,
      onRecover:()=>{trackLumenEvent("pwa_first_open_choice",null,{choice:"recover",qa:qaActive});openEmailAccountOffer("login")},
      onNewAdventure:()=>{trackLumenEvent("pwa_first_open_choice",null,{choice:"new",qa:qaActive});firstWelcome.show()}}):null;
    if(pwaWelcome){pwaWelcome.show();trackLumenEvent("pwa_first_open_shown",null,{qa:qaActive})}
    else firstWelcome.show();
   }
  }
 }catch{firstWelcome?.cancel()}
 if(!firstWelcome?.active)maybeShowReturnWelcome();
 // #1035: a push « duel result » adds `duel=1` and opens the result of that challenge (#896).
 const focus=new URL(location.href).searchParams.get('myChallenges');if(focus)openMyChallenges(focus,{duel:new URL(location.href).searchParams.get('duel')==='1'});else loadMyChallenges();
 // #1035: a push « final ranking » or « weekly recap » opens that day or that week once,
 // on the existing screens (Défis in V2). Nothing is opened for a visitor or a future date.
 {const url=new URL(location.href),day=url.searchParams.get('dailyResult'),week=url.searchParams.get('dailyWeek'),target=day||week;
  if(day!==null||week!==null){
   url.searchParams.delete('dailyResult');url.searchParams.delete('dailyWeek');history.replaceState(history.state,'',url.pathname+url.search+url.hash);
   if(lumenUser&&!socialChallenge&&!firstWelcome?.active&&/^20\d{2}-\d{2}-\d{2}$/.test(target||'')&&target<=parisDay()){
    if(v2Shell.active())openChallengesAt(target,{weekly:!day});
    else void openDailyWeek(parisDay(),'recap',weekMonday(target)).then(()=>day?openDailyDay(day):null);
   }
  }}
 // #1035: a grouped push « several new challenges » opens the friends' challenges once.
 {const url=new URL(location.href);if(url.searchParams.get('friends')==='challenges'){url.searchParams.delete('friends');history.replaceState(history.state,'',url.pathname+url.search+url.hash);if(lumenUser)openFriends()}}
 // #1013: « Mon ciel » at the end of the Défi du jour opens Mon ciel once.
 const bootUrl=new URL(location.href);
 if(bootUrl.searchParams.get('sky')==='1'){bootUrl.searchParams.delete('sky');history.replaceState(history.state,'',bootUrl.pathname+bootUrl.search+bootUrl.hash);if(!socialChallenge&&!firstWelcome?.active)openJourneyMap(true)}
}
// #1109: the shipped V2 chrome is on before the first board/quest render, so a
// restored, paused or dated-link attempt is never shown in V1 first. Presentation
// only: the board, attempt, clock and saves are untouched.
v2Shell.apply(true);setupV2MySpace(document,t);
sevenDays=createSevenDays({document,section:document.getElementById('mySpaceSevenDays'),t,owner:()=>lumenUser?.id,
 rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({error:new Error('cloud_unavailable')})});
document.addEventListener('lumen:profile-ready',()=>sevenDays.account(lumenUser?.id||null));v2Play?.apply(true);
const gameBoot=bootGame();
// Never delay dated links, offline play or teaching on the interface choice.
void gameBoot.then(()=>{uxEntryReady=true;queueUxVariant()});

setupBetaFeedback();
const manualCrossTipOk=document.getElementById("manualCrossTipOk");if(manualCrossTipOk)manualCrossTipOk.onclick=closeManualCrossTip;
const guidedAck=document.getElementById("guidedAck");if(guidedAck)guidedAck.onclick=closeGuidedConflict;
const originalHintHandler=applyHint;
const verifyBtn=document.getElementById("verify");
if(verifyBtn)verifyBtn.onclick=()=>{
 if(celebrated||guidedPending||verifyPending||scriptedLearningActive())return;
 if(!guestDailyAssistance('verify',runVerification))runVerification();
};
const verifyFix=document.getElementById("verifyFix");if(verifyFix)verifyFix.onclick=fixVerificationErrors;
const nicknameSave=document.getElementById("nicknameSave");if(nicknameSave)nicknameSave.onclick=async()=>{const input=document.getElementById("nicknameInput"),result=await saveLumenNickname(input?.value);if(result.ok)showRewardToast("Pseudo enregistré ✦");else showRewardToast(result.reason==="length"?"Pseudo : 3 à 20 caractères":result.reason==="unavailable"?"Ce pseudo est déjà utilisé":"Ce pseudo n’est pas valide")};
const guidedErrors=document.getElementById("guidedErrors");if(guidedErrors)guidedErrors.onchange=()=>{if(questLearningRules(activeQuestOrdinal()).forcedGuided&&!replayMode){guidedErrors.checked=true;return}localStorage.setItem("lumenGuidedErrors",guidedErrors.checked?"on":"off")};
const accountOptinEnable=document.getElementById("accountOptinEnable"),accountOptinLater=document.getElementById("accountOptinLater");if(accountOptinEnable)accountOptinEnable.onclick=()=>{signupFunnel.step('method_google');return acceptAccountOffer()};
{const fallback=document.getElementById("accountGoogleFallback"),box=document.getElementById("accountOptin");
 if(fallback)fallback.onclick=acceptAccountOfferByRedirect;
 // Closing the dialog, by any path, ends the direct sign-in surface.
 if(box&&typeof MutationObserver==="function")new MutationObserver(()=>{if(box.hidden)resetGoogleDirect()}).observe(box,{attributes:true,attributeFilter:["hidden"]})}if(accountOptinLater)accountOptinLater.onclick=dismissAccountOffer;const passwordSubmit=document.getElementById("accountPasswordSubmit");
if(passwordSubmit)passwordSubmit.onclick=submitAccountPassword;
const switcher=document.getElementById("accountAuthSwitch");if(switcher)switcher.onclick=()=>openEmailAccountOffer("login");const signupTab=document.getElementById("accountSignupTab");if(signupTab)signupTab.onclick=()=>openEmailAccountOffer("signup");const visibility=document.getElementById("accountPasswordVisibility");if(visibility)visibility.onclick=()=>{const input=document.getElementById("accountPassword");if(!input)return;input.type=input.type==="password"?"text":"password";visibility.setAttribute("aria-label",input.type==="password"?"Afficher le mot de passe":"Masquer le mot de passe");};
const closeAccount=document.getElementById("accountOptinClose");if(closeAccount)closeAccount.onclick=dismissAccountOffer;
const accountLater=document.getElementById("accountOptinLater");if(accountLater)accountLater.onclick=dismissAccountOffer;
const retryAccountSync=document.getElementById("retryAccountSync");if(retryAccountSync)retryAccountSync.onclick=retryAccountCloudSync;
const showAccountSyncDiagnostic=document.getElementById("showAccountSyncDiagnostic");if(showAccountSyncDiagnostic)showAccountSyncDiagnostic.onclick=showAccountCloudDiagnostic;
const diagnosticConsent=document.getElementById('diagnosticConsent');if(diagnosticConsent)diagnosticConsent.onchange=changeDiagnosticPreference;
const supportHost=document.getElementById('supportAssistance');
if(supportHost){
 supportSession=mountSupportPanel(supportHost,{storage:localStorage,
  context:()=>({userId:lumenUser?.id,client:lumenSupabase,qa:qaActive}),
  capture:async(ctx,code)=>{
   const copy=captureSupportCopy({storage:localStorage,owner:ctx.userId,code,version:appVersion()});
   try{const queues=await inspectCommandOutboxes(ctx.userId);for(const name of ['Canonical','Legacy','Wallet']){const queue=queues[name];if(queue?.complete)copy.copies[0].facts.push({quest:0,metric:'pending'+name,value:queue.pending.length})}}catch{}
   return copy;
  }});
 installDiagnosticListeners(window,{capture:code=>supportSession.incident(code),refresh:()=>supportSession.refresh()});
 window.addEventListener('storage',event=>{if(event.key==='lumenSupportRevocationsV1')void supportSession.refresh()});
 // Local clock enforces expiry even while the phone stays offline.
 setInterval(()=>{supportSession.changed();const v=supportSession.view();if(v.dossier?.state==='active'&&Date.parse(v.dossier.expires_at)<=Date.now())void supportSession.refresh()},30000);
}
// #962/#959: the full account copy is now an option of « Signaler un problème »
// (one help entry). Ticking it is the explicit consent; its text is shown first.
const supportQuickSend=createSupportQuickSend({session:()=>supportSession,dialog:lumenConfirm,t,button:null,status:document.getElementById('feedbackFullCopyStatus')});
const archiveAccountStorage=document.getElementById('archiveAccountStorage');if(archiveAccountStorage)archiveAccountStorage.onclick=compactAccountStorage;
const exportAccountStorage=document.getElementById('exportAccountStorage');if(exportAccountStorage)exportAccountStorage.onclick=()=>exportLumenRecoveryBundle().catch(()=>{document.getElementById('accountStorageStatus').textContent='Export incomplet : les sauvegardes restent conservées.'});
if(exportAccountStorage){
 const recoveryButton=document.createElement('button'),recoveryFile=document.createElement('input');
 recoveryButton.id='applyReviewedRecovery';recoveryButton.type='button';recoveryButton.textContent='Appliquer une récupération validée';
 recoveryFile.type='file';recoveryFile.accept='.json,application/json';recoveryFile.hidden=true;
 recoveryFile.id='reviewedRecoveryFile';recoveryFile.setAttribute('aria-label','Fichier de récupération validée');
 exportAccountStorage.after(recoveryButton,recoveryFile);
 recoveryButton.onclick=()=>recoveryFile.click();
 recoveryFile.onchange=async()=>{
  const file=recoveryFile.files?.[0],accountId=lumenUser?.id,client=lumenSupabase,status=document.getElementById('accountStorageStatus');
  const sessionValid=()=>!!accountId&&lumenUser?.id===accountId&&lumenSupabase===client&&!qaActive;
  recoveryFile.value='';if(!file)return;
  if(!sessionValid()||!client||file.size>4096){status.textContent='Récupération non appliquée : vérifie le compte et le fichier reçu.';return}
  recoveryButton.disabled=true;status.textContent='Vérification de la récupération et conservation des sauvegardes…';
  try{
   const plan=JSON.parse(await file.text());
   if(!sessionValid())throw Error('Compte changé');
   await applyApprovedDeviceRecovery(plan,{storage:localStorage,client,userId:accountId,sessionValid});
   if(sessionValid())location.reload();
  }catch{status.textContent='Récupération non appliquée. Le fichier doit correspondre à ce compte et à sa sauvegarde actuelle ; les copies et opérations en attente restent conservées.'}
  finally{recoveryButton.disabled=false}
 };
}
const copyAccountSyncDiagnostic=document.getElementById("copyAccountSyncDiagnostic");if(copyAccountSyncDiagnostic)copyAccountSyncDiagnostic.onclick=copyAccountCloudDiagnostic;
const closeAccountSyncDiagnostic=document.getElementById("closeAccountSyncDiagnostic");if(closeAccountSyncDiagnostic)closeAccountSyncDiagnostic.onclick=()=>{document.getElementById("accountSyncDiagnosticPanel").hidden=true};
const passwordRecoveryForm=document.getElementById("passwordRecoveryForm");if(passwordRecoveryForm)passwordRecoveryForm.addEventListener("submit",submitPasswordRecovery);
const passwordRecoveryAction=document.getElementById("passwordRecoveryAction");if(passwordRecoveryAction)passwordRecoveryAction.onclick=completePasswordRecovery;
const passwordRecoveryLater=document.getElementById("passwordRecoveryLater");if(passwordRecoveryLater)passwordRecoveryLater.onclick=postponePasswordRecovery;

const recovery=document.getElementById("accountRecovery");if(recovery)recovery.onclick=recoverAccountPassword;
const authLinkResultAction=document.getElementById("authLinkResultAction");if(authLinkResultAction)authLinkResultAction.onclick=completeAuthLinkResult;

const installEnable=document.getElementById("installEnable"),installLater=document.getElementById("installLater");if(installEnable)installEnable.onclick=installLumen;{const createFirst=document.getElementById("installCreateAccount");if(createFirst)createFirst.onclick=installCreateAccountFirst}if(installLater)installLater.onclick=dismissInstallLater;if(lumenInstallRequested)setTimeout(()=>void offerRequestedInstall(),1200);const successShare=document.getElementById("successShare");if(successShare)successShare.onclick=createSocialChallengeFromSuccess;
const nativeChallengeShare=document.getElementById("challengeNativeShare"),copyChallengeLink=document.getElementById("challengeCopyLink"),closeChallengeShare=document.getElementById("challengeShareClose");if(nativeChallengeShare)nativeChallengeShare.onclick=sharePendingChallenge;if(copyChallengeLink)copyChallengeLink.onclick=copyPendingChallenge;if(closeChallengeShare)closeChallengeShare.onclick=()=>document.getElementById("challengeShareModal").hidden=true;
const openChallenges=document.getElementById("openMyChallenges"),closeChallenges=document.getElementById("myChallengesClose");if(openChallenges)openChallenges.onclick=()=>openMyChallenges();if(closeChallenges)closeChallenges.onclick=()=>document.getElementById("myChallengesModal").hidden=true;
setupFriends();
// #898 Lot 4: single social entry point over the existing screens and counters.
// #898 PR B: in-app notifications derived from the same reads (no push, no new server state).
// (`socialHub` is declared before the V2 shell, which reads it from its first render.)
const adventurePodium=createAdventurePodiumClient({win:window,
 owner:()=>!qaActive&&v2Shell.active()?lumenUser?.id:null,
 rpc:(name,args)=>lumenSupabase?.rpc(name,args)||Promise.resolve({error:true})});
const podiumAdventure=id=>CONTENT_PACKS.find(pack=>pack.id===id);
const socialNotifications=createSocialNotifications({t,getOwner:()=>lumenUser?.id||null,
 fetchFriends:()=>friendsClient.list(),fetchInbox:()=>friendsClient.inbox(),fetchSent:()=>challengeClient.sent(),
 fetchPodium:({force})=>adventurePodium.events(force),
 // #1415: the answer to a report, from the summary « Mes signalements » already reads.
 reportReply:()=>myReports?.summary()??null,
 adventureName:id=>{const pack=podiumAdventure(id);return pack?adventureDisplayName(pack,t):null},
 // #1413: a chapter podium is named like its line of « Chapitres et aventures ».
 chapterName:id=>{const chapter=chapterById(id);return chapter?t(chapter.titleKey):null},
 questLabel:row=>challengeQuestLabel(row),onChange:()=>{socialHub?.refresh();if(v2Shell.active())v2Shell.render()},
 // #1101: V2 only — consulted or swiped notifications leave the active list and the bell.
 dismissible:()=>v2Shell.active(),
 open:event=>{if(event.target.type==='challenge')location.href=socialChallengeUrl(event.target.id);else if(event.target.type==='my-challenges')openMyChallenges(event.target.id,{duel:true});else if(event.target.type==='adventure-podium'){const pack=podiumAdventure(event.target.id);if(pack)groupRanking?.open({adventureId:pack.id,adventureName:adventureDisplayName(pack,t)})}else if(event.target.type==='chapter-podium'){const chapter=chapterById(event.target.id);if(chapter)groupRanking?.open({chapterId:chapter.id,chapterName:t(chapter.titleKey)})}else if(event.target.type==='my-reports')myReports?.open({origin:document.getElementById('v2Bell')||document.getElementById('mobileAccount')});else document.getElementById("openFriends")?.click()}});
socialHub=setupSocialHub({t,isSignedIn:()=>!!lumenUser,menuTitleKey:()=>'v2.navSocial',returnFocusFallback:()=>document.querySelector('#v2Nav [data-v2-tab="social"]'),onSignIn:()=>openAccountFrom('social','signup'),notifications:socialNotifications,onOpen:()=>{void refreshFriendsBadge();void loadMyChallenges();void circles?.refreshBadge()}});
document.getElementById("openFriends")?.addEventListener("click",()=>socialNotifications.markKindSeen("friend-accepted"));
// #929 (EPIC #928 V1): private circles behind « Mes cercles ». The server owns
// every rule; a ?circle= link stays in the URL until it is used or declined.
// #928: circles are switched off. The entry stays hidden, no circle request is sent,
// and an old ?circle= link says so once, then leaves the address.
const circleClient=createCircleClient({rpc:(name,args)=>lumenSupabase?lumenSupabase.rpc(name,args):Promise.resolve({data:null,error:new Error('cloud_unavailable')})});
function forgetCircleLink(){try{const url=new URL(location.href);if(url.searchParams.has('circle')){url.searchParams.delete('circle');history.replaceState(history.state,'',url.pathname+url.search+url.hash)}}catch{}}
const circles=setupCircles({t,client:circleClient,baseUrl:()=>new URL(new URL(smartLinkUrl(contentLocale())).pathname,location.origin).href,isSignedIn:()=>!!lumenUser,formatDuration,
 questLabel:(id,revision)=>challengeQuestLabel({stable_quest_id:id,grid_revision:revision}),
 friends:async()=>friendsOnly(await friendsClient.list()).map(friend=>friend.nickname),
 share:async(url,name)=>{const data={title:t('circles.shareTitle',{name:name||''}),text:t('circles.shareTitle',{name:name||''}),url};
  if(await tryNativeShare(navigator,data)==='shared')return true;return await tryCopyShare(navigator,url)},
 confirm:options=>lumenConfirm().open(options),onSignIn:()=>openAccountFrom('social','signup'),onLinkDone:forgetCircleLink,enabled:()=>privateCirclesEnabled(window)});
{const entry=document.getElementById("openCircles");if(entry){entry.hidden=!privateCirclesEnabled(window);entry.addEventListener("click",()=>void circles?.open())}}
{const link=readCircleToken(location.href);if(link)void circles?.open({link})}
window.addEventListener("online",()=>{void socialNotifications.refresh({force:true})});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void socialNotifications.refresh()});
void socialNotifications.refresh();
document.getElementById("challengeResultClose")?.addEventListener("click",closeDuelCard);
document.getElementById("challengeResultCopy")?.addEventListener("click",event=>void copyDuelLink(event.currentTarget.dataset.copyLink));
document.getElementById("challengeResultModal")?.addEventListener("keydown",event=>{if(event.key==="Escape"&&!document.getElementById("challengeResultClose").hidden){event.stopPropagation();closeDuelCard()}});
const challengeHome=document.getElementById("challengeResultHome"),challengeReshare=document.getElementById("challengeResultReshare");if(challengeHome)challengeHome.onclick=()=>{location.href=location.pathname};if(challengeReshare)challengeReshare.onclick=()=>{document.getElementById("challengeResultModal").hidden=true;createSocialChallengeFromSuccess()};
const dailyPushClient=createDailyPushClient({
 win:window,getOwner:()=>qaActive?null:lumenUser?.id,locale:contentLocale,
 rpc:(name,args)=>lumenSupabase?.rpc(name,args)||Promise.resolve({error:true}),
});
dailyPushSettings=setupDailyPushSettings({document,t,context:()=>pushContext(window),storage:localStorage,
 canOpenSettings:()=>canOpenAppSettings(pushContext(window),LUMEN_NATIVE_VERSION),client:dailyPushClient});
// #1034: back from Android's notification switch: Mon espace opens on Notifications
// #1034: back from the system or browser settings, the open panel or offer is re-read once.
document.addEventListener('visibilitychange',()=>{if(!document.hidden){dailyPushSettings.refreshDevice();dailyPushSettings.foreground()}});
window.addEventListener('online',()=>dailyPushSettings.refreshDevice());
// #1035 lot 1: one accord per category, off by default; hidden while the server keeps
// the social push closed. The reminder above is not read or changed by it.
{const socialPushClient=createSocialPushClient({win:window,getOwner:()=>qaActive?null:lumenUser?.id,locale:contentLocale,
  rpc:(name,args)=>lumenSupabase?.rpc(name,args)||Promise.resolve({error:true})});
 socialPushSettings=setupSocialPushSettings({document,t,client:socialPushClient});
 markChallengeInboxSeen=createInboxSeenMarker({client:socialPushClient,
  rpc:(name,args)=>lumenSupabase?.rpc(name,args)||Promise.resolve({error:true})});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)socialPushSettings.refreshDevice()});}
// #1349: Mon espace → Préférences → Notifications, one dedicated screen for the reminder
// (one account switch, this device's state below) and, when served, the friends' pushes.
notificationSettings=setupNotificationSettings({document,t,daily:dailyPushSettings,social:socialPushSettings,podium:adventurePodium,
 onPodiumChanged:()=>{void socialNotifications.refresh({force:true})},
 season:()=>{const presentation=dailyPresentation(seasonalDay,contentLocale());return presentation.event?presentation.title:null}});
const pushEnable=document.getElementById("pushEnable"),pushLater=document.getElementById("pushLater");
if(pushEnable)pushEnable.onclick=enableLumenPush;
if(pushLater)pushLater.onclick=dismissPushLater;
markLumenSeen();
if(!qaActive)void cloudMergeHistoricalPerformance(lumenAnonymousId).catch(()=>recordCloudDiagnostic('historical_merge_pending',{reason:'network_or_storage'}));
function initializeAccountSession(){
 const connect=()=>initLumenCloud().catch(error=>{recordCloudDiagnostic('auth_initialization_failed',{errorCode:String(error?.code||'unknown').slice(0,48)});cloudProfileFailure={reason:'restore_failed'};updateAuthUI();if(isNetworkFailure(error))enterNetworkUnavailable('auth');console.warn('Lumen session initialization failed',error)});
 const offline=offlineStartupUser();
 if(navigator.onLine===false&&(offline||accountSwitchPending())){
  if(offline){
   // Continue the verified local profile while Auth is unavailable.
   persistenceModel.lumenUser=offline;updateLocaleAccount();updateAuthUI();
   void resumeOfflineAfterAuth(offline.id,lumenSupabase);
  }
  window.addEventListener('online',()=>void connect(),{once:true});
  return Promise.resolve();
 }
 // #847: a hanging backend must not hold a verified owner on the neutral screen.
 setTimeout(()=>void networkWatchdog(),15000);
 return connect();
}
async function backendReachable(timeout=8000){
 if(!lumenSupabase)return false;
 try{
  const reply=await Promise.race([lumenSupabase.rpc('lumen_get_profile'),new Promise(resolve=>setTimeout(()=>resolve({timedOut:true}),timeout))]);
  return !reply?.timedOut&&!isNetworkFailure(reply?.error,reply?.status)&&!isServerOutage(reply?.error,reply?.status);
 }catch{return false}
}
function enterNetworkUnavailable(reason){
 if(qaActive||cloudProfileReady)return false;
 let owner=null;try{owner=localStorage.getItem('lumenCloudOwnerId')}catch{}
 // Guests are never held; another identity never borrows this cache.
 if(!owner||lumenUser&&lumenUser.id!==owner)return false;
 if(!networkUnavailable)recordCloudDiagnostic('network_unavailable',{reason:String(reason||'unknown').slice(0,24)});
 setNetworkUnavailable(true);
 const verified=!document.getElementById('accountSwitchHold')?.dataset.unverifiedOwner&&hasLocalProfile()?preparedOfflineUser(localStorage,{offline:true}):null;
 if(verified){
  if(!lumenUser){persistenceModel.lumenUser=verified;updateLocaleAccount()}
  cloudProfileFailure=null;
  void resumeOfflineAfterAuth(verified.id,lumenSupabase);
 }
 scheduleNetworkProbe(nextOutageDelay());updateAuthUI();refreshJourney();
 return !!verified;
}
// #1410: each start that meets the same outage waits twice as long before the next one
// (30 s up to 5 min), so an overloaded server is not reloaded in a loop.
const OUTAGE_KEY='lumenOutageStreakV1';
function nextOutageDelay(){
 let streak=0;
 try{streak=Math.max(0,Math.min(4,Number(sessionStorage.getItem(OUTAGE_KEY))||0));sessionStorage.setItem(OUTAGE_KEY,String(streak+1))}catch{}
 return Math.min(30000*2**streak,300000);
}
async function networkWatchdog(){
 if(qaActive||cloudProfileReady||networkUnavailable||navigator.onLine===false)return;
 let owner=null;try{owner=localStorage.getItem('lumenCloudOwnerId')}catch{}
 if(!owner||!(lumenUser||authSessionPending||accountSwitchPending()))return;
 // A slow but reachable server keeps the ordinary neutral screen and retry.
 if(await backendReachable()||cloudProfileReady)return;
 enterNetworkUnavailable('timeout');
}
function scheduleNetworkProbe(delay=30000){
 if(networkProbeTimer||!networkUnavailable)return;
 networkProbeTimer=setTimeout(async()=>{
  networkProbeTimer=null;
  if(!networkUnavailable)return;
  if(browserOnline()&&await backendReachable()){
   setNetworkUnavailable(false);recordCloudDiagnostic('network_restored',{});
   reloadWhenSafe();return;
  }
  scheduleNetworkProbe(Math.min(delay*2,300000));
 },delay);
}
// Restore the verified cloud path by the ordinary startup, never mid-move:
// a running attempt is persisted and resumes after the reload.
function reloadWhenSafe(){
 if(attemptEngine.snapshot()?.state!==ATTEMPT_STATES.RUNNING||document.visibilityState==='hidden'){location.reload();return}
 if(networkReloadPending)return;networkReloadPending=true;
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')location.reload()});
 updateAuthUI();
}
window.addEventListener('online',()=>{if(!networkUnavailable)return;clearTimeout(networkProbeTimer);networkProbeTimer=null;scheduleNetworkProbe(1000)});
// Idle Mon ciel: the only moment a daily pop-up (recap, closure, morning) may open.
// #1323: in V2 a quest left for Mon ciel stays PAUSED, possibly for days; it is not
// interrupted by a pop-up over Mon ciel and no longer holds it back. A running one does.
const dailyPopupSafe=()=>!qaActive&&cloudProfileReady&&!authSessionPending&&!socialChallenge&&skyFree();
// Mon ciel shown, free and idle: nothing over it, no quest running, page visible, online.
const skyFree=()=>document.getElementById('mapModal')?.hidden===false&&
  !(v2Shell.active()?['RUNNING']:['RUNNING','PAUSED']).includes(attemptEngine.snapshot()?.state)&&
  // #1101: #successOverlay is shown by its class, never by [hidden]: judge it as
  // the V2 shell does, otherwise no recap or closure could ever appear.
  // #1323: a dialog that is not displayed does not count either. The bonus-quest
  // prompt (#questStart) waits under Mon ciel without [hidden], masked by the V2
  // style: while such a quest waited, no daily pop-up could open.
  freeUnder(['mapModal']);
// Page visible, online, and no dialog other than the given screens.
const freeUnder=screens=>document.visibilityState==='visible'&&navigator.onLine!==false&&
  !document.querySelector('dialog[open]')&&
  ![...document.querySelectorAll('[role="dialog"]:not([hidden]),[role="alertdialog"]:not([hidden])')].some(node=>!screens.includes(node.id)&&isV2Visible(node)&&node.getClientRects().length>0);
const playDailyFromPopup=()=>{trackDaily('chip_opened');if(v2PlayHomeState().daily?.state==='done')void showDailyResultReadOnly();else handOffDaily()};
// #1520: the reminder proposed at two chosen moments (after a first official daily; on a
// phone that lost the permission), with the recap's own band.
reminderInvite=setupReminderInvite({document,storage:localStorage,t,offer:dailyPushSettings,
 context:()=>({owner:qaActive?null:lumenUser?.id,day:dailyClockDay(),enabled:v2Shell.active()&&!modulePauses.isPaused('notifications'),safe:dailyPopupSafe()}),
 phone:()=>({where:pushContext(window),permission:dailyPushClient.permission(),removed:dailyPushClient.removedHere()}),
 freeAfterDaily:()=>!socialChallenge&&freeUnder(['v2Competition','mapModal']),
 onEnabled:()=>showRewardToast(t('daily.pushOn')),onClosed:checkDailyPopups});
// V2 morning recap: yesterday's result and podium, the reminder band, then « Jouer ».
// It opens before the Monday closure, which follows once it is closed.
const dailyMorning=setupDailyMorning({document,storage:localStorage,t,locale:dailyLocale,formatDuration,
 readBoard:day=>dailyClient.board(day),onPlay:playDailyFromPopup,
 pushOffer:{releaseOffer:()=>dailyPushSettings.releaseOffer(),
  morningOffer:async host=>{if(modulePauses.isPaused('notifications'))return false;const offered=await dailyPushSettings.morningOffer(host);if(offered)reminderInvite.recapOffered();return offered}},
 onClosed:checkDailyPopups,
 context:()=>({owner:lumenUser?.id,client:lumenSupabase,day:dailyQuestToday?.day,
  enabled:v2Shell.active()&&!!dailyQuestToday?.enabled&&dailyTodayFresh()&&dailyQuestToday.day===dailyClockDay(),
  localToday:v2PlayHomeState().daily?.state??'open',safe:dailyPopupSafe()})});
const dailyRecaps=setupDailyRecaps({document,t,locale:dailyLocale,formatDuration,
 // #1151: in V2 the only ranking pop-up is the week closure (#1124); a day or week
 // board is consulted in Défis, never shown on its own during the week.
 accept:recap=>!v2Shell.active()||recap.kind==='week_closure',
 context:()=>({owner:lumenUser?.id,client:lumenSupabase,day:dailyClockDay(),safe:dailyPopupSafe()}),
 read:()=>withTimeout(dailyClient.recap()),seen:recap=>dailyClient.recapSeen(recap),celebrate:()=>victorySound(),
 playDaily:playDailyFromPopup,onClosed:checkDailyPopups,
 ownerChanged:()=>{dailyWeekRequest++;dailyFinalBoards.clear();closeDailyDay();document.getElementById('dailyWeekModal').hidden=true},
 openBoard:async recap=>{
  await openDailyWeek(parisDay(),'recap',weekMonday(recap.day));
  await openDailyDay(recap.day,null,recap.kind==='week');
 }
});
observeForV2Hints(document.getElementById('mapModal'),{attributes:true,attributeFilter:['hidden']});
observeForV2Hints(document.getElementById('v2PlayHome'),{attributes:true,attributeFilter:['hidden']});
dailyPopups=createDailyPopups({fresh:dailyTodayFresh,ready:()=>!!lumenUser&&dailyPopupSafe(),
 refresh:refreshDailyDiscoveryIfVisible,morning:dailyMorning,recaps:dailyRecaps,reminder:reminderInvite});
// #1369: Google Play's own review card, in the Android app only (store-review.js).
// #1496: outside it, the window that leads to Google Play. QA never opens the native card.
const reviewPlace=()=>{const place=pushContext(window);return qaActive&&place==='android-app'?null:place};
// The result screen, celebration over and result confirmed, with nothing else to say.
const resultFree=()=>victoryCelebrationOver&&celebrated&&freeUnder(['skyReveal','successOverlay'])&&
 (host=>!host.hidden&&!host.dataset.sync&&!host.classList.contains('mastery-prelude-playing'))(document.getElementById('skyReveal'))&&
 !(guestInviteMoment&&guestInviteEligible()&&invitePacing.due());
nativeUpdate=createNativeUpdate({link:document.getElementById('nativeAppUpdate'),where:reviewPlace,nativeVersion:LUMEN_NATIVE_VERSION,
 load:async()=>{const reply=await fetch(POLICY_URL,{cache:'no-cache'});if(!reply.ok)throw Error('policy_http');return reply.json()}});
storeReview=createStoreReview({storage:localStorage,session:sessionStorage,key:qaKey(STORE_REVIEW_KEY),where:reviewPlace,nativeVersion:LUMEN_NATIVE_VERSION,
 safe:()=>!socialChallenge&&!learningReplayActive()&&!friendsShareMemory.shownThisSession()&&!challengeInviteShown&&!playInvitationShown&&(skyFree()||resultFree()),
 openUrl:url=>{window.location.href=url},invite:()=>playRating.show()});
// Aide: a plain link to the Play listing (Google asks not to open its card from a button)
// and the choice not to be asked again. Android only.
{
 const box=document.getElementById('helpRate'),link=document.getElementById('helpRatePlay'),mute=document.getElementById('helpRateMute');
 const place=pushContext(window);
 if(box&&link&&mute&&['android-app','android-browser'].includes(place)){
  link.href=PLAY_STORE_URL;link.dataset.gameText=place==='android-app'?'playRating.help':'playRating.helpWeb';link.textContent=t(link.dataset.gameText);
  mute.checked=storeReview.optedOut();mute.onchange=()=>{if(!storeReview.setOptOut(mute.checked))mute.checked=storeReview.optedOut()};
  box.hidden=false;
 }
}
new MutationObserver(checkDailyPopups).observe(document.getElementById('mapModal'),{attributes:true,attributeFilter:['hidden']});
watchDialogs({document,notify:()=>{if(document.getElementById('mapModal')?.hidden===false)checkDailyPopups();else storeReview?.check()}});
document.addEventListener('lumen:profile-ready',checkDailyPopups);
// #1194: the invitation needs a verified profile; Mon ciel may have opened before it.
document.addEventListener('lumen:profile-ready',()=>{reportPlayNativeSession();void maybeShowPlayInvitation();resumeRankingTarget();
 // #1548: back in Lumen, on a visible page: a prepared invitation is dropped, an opened one is noted.
 if(!document.hidden){socialPushSettings.refreshDevice();const duel=virtualDuelId(location.search);if(duel)socialPushSettings.invitationOpened(duel)}});
checkDailyPopups();
const accountSessionStart=previewDay?null:initializeAccountSession();
if(accountSessionStart)void accountSessionStart.then(async()=>{
 await gameBoot;queueUxVariant();
 void refreshAccountLocale();
 // #1115: never leave the cold-start mask on, even if the arrival was skipped.
 await Promise.resolve();
 delete document.documentElement.dataset.v2Boot;
 return retryGuestClaims();
});
else{authSessionPending=false;updateAuthUI()}
// #1034: back from Android's notification switch, Mon espace opens on Notifications
// once the account is known (the single account start, never a second one); the
// player's own request then completes (daily-push.js).
if(PUSH_SETTINGS_RETURNED&&accountSessionStart)void accountSessionStart.then(()=>{
 const account=document.getElementById('mobileAuthPopover');
 if(account?.hidden)document.getElementById('mobileAccount')?.click();
 notificationSettings?.open();
 dailyPushSettings.returnFromSettings(PUSH_SETTINGS_RETURNED.android);
});

function canReloadForAppUpdate(){
 if(authSessionPending||accountSwitchPending()||passwordRecoveryPending()||
    cloudProfileBusy||cloudProfileTimer!==null||canonicalVictoryInFlight||legacyVictoryBusy||
    pendingVictoryView||stripeReturnInFlight||socialChallenge)return false;
 if(liveAbandonableAttempt())return false;
 return !Array.from(document.querySelectorAll('[role="dialog"]:not([hidden]), #successOverlay.show'))
  .some(dialog=>dialog.getClientRects().length>0);
}
if(!previewDay)setupAppUpdates({window,document,navigator,location,caches:window.caches,console,appVersion,canReload:canReloadForAppUpdate});

// #1458: read once the game is open, then when the player comes back to it.
addEventListener('load',()=>setTimeout(refreshModulePauses,4000),{once:true});
if(document.readyState==='complete')setTimeout(refreshModulePauses,4000);
document.addEventListener('visibilitychange',refreshModulePauses);

// Preserve the public browser testing entry points.
wireLumenErasureControls();
window.runHintTests=runHintTests;
window.lumenDiagnostics=createDiagnostics(testModel,{init,runHintTests,setSoundEnabled,closeTutorial,hideSuccess,render,
 consumeArrival:()=>{v2Arrived=true;delete document.documentElement.dataset.v2Boot;if(!document.getElementById('mapModal').hidden)document.getElementById('closeMap')?.click()}});
Object.assign(window.lumenDiagnostics,{serviceLoad:()=>serviceLoad.snapshot(),uxArrived:()=>v2Arrived,previewChapter:()=>previewChapterTransition(),screens:()=>screenJournal?.snapshot()??null,dailyEntry:()=>dailyEntry?{...dailyEntry}:null,skySnapshot:()=>skyNavigation.snapshot(),setSkyCatalogue:(model,{reset=true}={})=>{mapCatalogueOverride=model;if(reset)skyNavigation.open();else skyNavigation.render()},refreshSky:()=>skyNavigation.render()});
}
