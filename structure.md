# Project Structure

```
watchanime/
├── app
│   ├── [slug]
│   │   └── page.js
│   ├── adult-content
│   │   └── page.js
│   ├── adult-details
│   │   └── page.js
│   ├── adult-results
│   │   └── page.js
│   ├── anime
│   │   └── [slug]
│   │       └── page.js
│   ├── anime-image-search
│   │   └── page.js
│   ├── animes
│   │   └── page.js
│   ├── api
│   │   ├── adult
│   │   │   ├── details
│   │   │   │   └── route.js
│   │   │   ├── file-download
│   │   │   │   └── route.js
│   │   │   ├── preview
│   │   │   │   └── route.js
│   │   │   └── search
│   │   │       └── route.js
│   │   ├── ai
│   │   │   └── ask
│   │   │       └── route.js
│   │   ├── anime
│   │   │   ├── details
│   │   │   │   └── route.js
│   │   │   └── search
│   │   │       └── route.js
│   │   ├── anime-covers
│   │   │   └── route.js
│   │   ├── anime-rating
│   │   │   └── route.js
│   │   ├── audio-story
│   │   │   ├── embedded-art
│   │   │   │   └── route.js
│   │   │   └── scan
│   │   │       └── route.js
│   │   ├── close-vlc
│   │   │   └── route.js
│   │   ├── download-image
│   │   │   └── route.js
│   │   ├── eporner
│   │   │   ├── sync
│   │   │   │   └── route.js
│   │   │   └── route.js
│   │   ├── image
│   │   │   └── route.js
│   │   ├── image-base64
│   │   │   └── route.js
│   │   ├── manage-folder
│   │   │   └── route.js
│   │   ├── manga
│   │   │   ├── details
│   │   │   │   └── route.js
│   │   │   ├── download
│   │   │   │   └── route.js
│   │   │   ├── scan
│   │   │   │   └── route.js
│   │   │   ├── search
│   │   │   │   └── route.js
│   │   │   └── stream
│   │   │       └── route.js
│   │   ├── manga-covers
│   │   │   └── route.js
│   │   ├── manga-rating
│   │   │   └── route.js
│   │   ├── media
│   │   │   ├── [mediaId]
│   │   │   │   ├── metadata
│   │   │   │   │   └── route.js
│   │   │   │   ├── stream
│   │   │   │   │   └── route.js
│   │   │   │   └── subtitles
│   │   │   │       └── route.js
│   │   │   ├── health
│   │   │   │   └── route.js
│   │   │   └── resolve
│   │   │       └── route.js
│   │   ├── movies
│   │   │   ├── details
│   │   │   │   └── route.js
│   │   │   ├── search
│   │   │   │   └── route.js
│   │   │   ├── select-file
│   │   │   │   └── route.js
│   │   │   └── verify-file
│   │   │       └── route.js
│   │   ├── music
│   │   │   └── home
│   │   │       └── route.js
│   │   ├── notifications
│   │   │   ├── broadcast
│   │   │   │   └── route.js
│   │   │   ├── generate-caption
│   │   │   │   └── route.js
│   │   │   └── send
│   │   │       └── route.js
│   │   ├── omdb
│   │   │   └── route.js
│   │   ├── play
│   │   │   └── route.js
│   │   ├── release-calendar
│   │   │   └── route.js
│   │   ├── scan
│   │   │   └── route.js
│   │   ├── select-folder
│   │   │   └── route.js
│   │   ├── select-image
│   │   │   └── route.js
│   │   ├── stream
│   │   │   ├── host
│   │   │   │   └── route.js
│   │   │   ├── library
│   │   │   │   └── route.js
│   │   │   ├── network
│   │   │   │   └── route.js
│   │   │   ├── pair
│   │   │   │   └── route.js
│   │   │   ├── ping
│   │   │   │   └── route.js
│   │   │   └── store.js
│   │   ├── top-rated
│   │   │   └── route.js
│   │   ├── upcoming
│   │   │   ├── animes
│   │   │   │   └── route.js
│   │   │   └── movies
│   │   │       └── route.js
│   │   ├── upload-imgbb
│   │   │   └── route.js
│   │   ├── video
│   │   │   ├── keyframe
│   │   │   │   └── route.js
│   │   │   ├── metadata
│   │   │   │   └── route.js
│   │   │   ├── stream
│   │   │   │   └── route.js
│   │   │   └── subtitles
│   │   │       └── route.js
│   │   ├── vlc-status
│   │   │   └── route.js
│   │   ├── watchlist
│   │   │   ├── details
│   │   │   │   └── route.js
│   │   │   ├── recommendations
│   │   │   │   └── route.js
│   │   │   ├── search
│   │   │   │   └── route.js
│   │   │   └── seasons
│   │   │       └── route.js
│   │   └── youtube
│   │       ├── duration
│   │       │   └── route.js
│   │       ├── playlist
│   │       │   └── route.js
│   │       └── qualities
│   │           └── route.js
│   ├── audio-player
│   │   └── [slug]
│   │       └── page.js
│   ├── audio-story
│   │   └── [slug]
│   │       └── page.js
│   ├── components
│   │   ├── adult
│   │   │   ├── AdultAgeGate.js
│   │   │   ├── AdultNavbar.js
│   │   │   └── AdultVideoCard.js
│   │   ├── dashboard
│   │   │   ├── cards
│   │   │   │   ├── ContinueWatchingCard.js
│   │   │   │   ├── MediaCard.js
│   │   │   │   └── TopRatedMasterpieceCard.js
│   │   │   ├── data
│   │   │   │   └── popularCategoriesData.js
│   │   │   ├── layout
│   │   │   │   ├── DashboardFooter.js
│   │   │   │   ├── DashboardHero.js
│   │   │   │   ├── DashboardMobileMenu.js
│   │   │   │   ├── DashboardMoeCounter.js
│   │   │   │   ├── DashboardNavbar.js
│   │   │   │   └── MediaCategoriesBar.js
│   │   │   ├── modals
│   │   │   │   ├── AddAnimeModal.js
│   │   │   │   ├── AddAudioStoryModal.js
│   │   │   │   ├── AddMangaModal.js
│   │   │   │   ├── CustomAlertModal.js
│   │   │   │   ├── EditAnimeModal.js
│   │   │   │   ├── MediaCompleteConfirmModal.js
│   │   │   │   ├── MobileMediaActionSheet.js
│   │   │   │   └── SettingsModal.js
│   │   │   ├── sections
│   │   │   │   ├── AnimeSection.js
│   │   │   │   ├── AudioStoriesSection.js
│   │   │   │   ├── ContinueWatchingSection.js
│   │   │   │   ├── DashboardMusicDiscoverySections.js
│   │   │   │   ├── EndlessGenreSections.js
│   │   │   │   ├── MangaSection.js
│   │   │   │   ├── MoviesSection.js
│   │   │   │   ├── PopularGenresSection.js
│   │   │   │   ├── PopularLanguagesSection.js
│   │   │   │   ├── ThisWeekSection.js
│   │   │   │   ├── TopRatedMasterpiecesSection.js
│   │   │   │   ├── TopRatedMoviesSection.js
│   │   │   │   ├── UpcomingAnimesSection.js
│   │   │   │   ├── UpcomingMoviesSection.js
│   │   │   │   ├── WatchlistSection.js
│   │   │   │   └── WebseriesSection.js
│   │   │   ├── skeletons
│   │   │   │   ├── ContinueWatchingSkeleton.js
│   │   │   │   ├── HeroSkeleton.js
│   │   │   │   ├── MediaCardSkeleton.js
│   │   │   │   ├── MediaRowSkeleton.js
│   │   │   │   └── TopRatedSkeleton.js
│   │   │   └── utils
│   │   │       └── dashboardHelpers.js
│   │   ├── eporner
│   │   │   ├── EpornerCarouselSection.js
│   │   │   ├── EpornerConsentGate.js
│   │   │   ├── EpornerFilterMenu.js
│   │   │   ├── EpornerHeader.js
│   │   │   ├── EpornerTypeIcons.js
│   │   │   └── EpornerVideoCard.js
│   │   ├── PDFReader
│   │   │   ├── AnnotationLayer.jsx
│   │   │   ├── AnnotationToolbar.jsx
│   │   │   ├── BookmarkPanel.jsx
│   │   │   ├── GestureManager.js
│   │   │   ├── OutlineSidebar.jsx
│   │   │   ├── PageRenderer.jsx
│   │   │   ├── PDFDocument.jsx
│   │   │   ├── PDFReader.jsx
│   │   │   ├── pdfUtils.js
│   │   │   ├── ReaderToolbar.jsx
│   │   │   ├── SearchPanel.jsx
│   │   │   ├── SettingsPanel.jsx
│   │   │   └── ThumbnailSidebar.jsx
│   │   ├── player
│   │   │   ├── AudioStoryPlayer.js
│   │   │   └── MediaServerPlayer.js
│   │   ├── vault
│   │   │   ├── HiddenVaultView.js
│   │   │   └── VaultManageModal.js
│   │   ├── AchievementsModal.js
│   │   ├── AddMovieModal.js
│   │   ├── AddWatchlistModal.js
│   │   ├── AddWebseriesModal.js
│   │   ├── AnimeCoverSearch.js
│   │   ├── AotQuoteFooter.js
│   │   ├── AskAiWidget.js
│   │   ├── AssignEpisodesModal.js
│   │   ├── AutoPushPrompt.js
│   │   ├── CookieConsent.js
│   │   ├── DuplicateWarningBanner.js
│   │   ├── EditAnimeModal.js
│   │   ├── EditMovieModal.js
│   │   ├── EditWatchlistModal.js
│   │   ├── EditWebseriesModal.js
│   │   ├── HelpShortcutsModal.js
│   │   ├── MangaCoverSearch.js
│   │   ├── MediaPreviewModal.js
│   │   ├── MobileBottomNav.js
│   │   ├── ModernTrackerLoader.js
│   │   ├── MovieDetailSkeleton.js
│   │   ├── NotificationBanner.js
│   │   ├── NotificationSettings.js
│   │   ├── OmdbRatingsBlock.js
│   │   ├── OmdbRefetchSection.js
│   │   ├── PwaRegistration.js
│   │   ├── RatingSourceSelector.js
│   │   └── TransferWatchlistModal.js
│   ├── context
│   │   ├── AuthContext.js
│   │   └── OfflineContext.js
│   ├── create-group
│   │   └── page.js
│   ├── eporner-category
│   │   └── page.js
│   ├── eporner-search
│   │   └── page.js
│   ├── genres
│   │   └── page.js
│   ├── group
│   │   ├── [group_name_slug]
│   │   │   └── page.js
│   │   └── page.js
│   ├── gs-eporner
│   │   ├── watch
│   │   │   └── [id]
│   │   │       └── page.js
│   │   └── page.js
│   ├── health
│   │   └── route.js
│   ├── history
│   │   └── page.js
│   ├── hooks
│   ├── languages
│   │   └── page.js
│   ├── lib
│   │   ├── adult
│   │   │   └── rapidApiClient.js
│   │   ├── eporner
│   │   │   ├── epornerDbSync.js
│   │   │   └── epornerStore.js
│   │   ├── music
│   │   │   ├── providers
│   │   │   │   ├── desEcb.js
│   │   │   │   ├── itunes.js
│   │   │   │   ├── jiosaavn.js
│   │   │   │   └── lyrics.js
│   │   │   ├── cache.js
│   │   │   ├── firebaseAdmin.js
│   │   │   ├── matchers.js
│   │   │   └── musicService.js
│   │   ├── fanartUtils.js
│   │   ├── mediaRegistry.js
│   │   └── youtubeCacheManager.js
│   ├── manga
│   │   └── [slug]
│   │       └── page.js
│   ├── media
│   │   └── [mediaId]
│   │       ├── metadata
│   │       │   └── route.js
│   │       ├── stream
│   │       │   └── route.js
│   │       └── subtitles
│   │           └── route.js
│   ├── movies
│   │   ├── [slug]
│   │   │   └── page.js
│   │   └── page.js
│   ├── notes
│   │   ├── [id]
│   │   │   └── page.js
│   │   └── page.js
│   ├── notifications
│   │   └── page.js
│   ├── pages
│   │   ├── AnimeDetail.js
│   │   ├── AnimesLibrary.js
│   │   ├── AudioStoryDetail.js
│   │   ├── AudioStoryPlayerContainer.js
│   │   ├── Dashboard.js
│   │   ├── MangaDetail.js
│   │   ├── MediaServerPlayerContainer.js
│   │   ├── MovieDetail.js
│   │   ├── MoviesLibrary.js
│   │   ├── ReleaseCalendarPage.js
│   │   ├── SchedulePage.js
│   │   ├── Stream.js
│   │   ├── WatchlistDetail.js
│   │   ├── WatchlistLibrary.js
│   │   ├── WebseriesDetail.js
│   │   ├── WebseriesLibrary.js
│   │   └── YoutubePlayerContainer.js
│   ├── player
│   │   └── [playerType]
│   │       └── [slug]
│   │           └── page.js
│   ├── pornstars
│   │   └── page.js
│   ├── reader
│   │   └── [slug]
│   │       └── page.js
│   ├── release-calendar
│   │   └── page.js
│   ├── results
│   │   └── page.js
│   ├── saved
│   │   └── page.js
│   ├── schedule
│   │   └── page.js
│   ├── stream
│   │   └── page.js
│   ├── types
│   │   └── music.js
│   ├── utils
│   │   ├── achievements.js
│   │   ├── ageRatingUtils.js
│   │   ├── aiConversations.js
│   │   ├── duplicateDetector.js
│   │   ├── imageCache.js
│   │   ├── indexedDBStore.js
│   │   ├── localStore.js
│   │   ├── mediaBannerGenerator.js
│   │   ├── mediaIndexedDB.js
│   │   ├── notifications.js
│   │   ├── omdbUtils.js
│   │   ├── parser.js
│   │   ├── ratingUtils.js
│   │   ├── scheduleStore.js
│   │   ├── serverBroadcast.js
│   │   ├── smartCollections.js
│   │   └── syncEngine.js
│   ├── watchlist
│   │   ├── [slug]
│   │   │   └── page.js
│   │   └── page.js
│   ├── web-series
│   │   ├── [slug]
│   │   │   └── page.js
│   │   └── page.js
│   ├── webseries
│   │   ├── [slug]
│   │   │   └── page.js
│   │   └── page.js
│   ├── firebase.js
│   ├── globals.css
│   ├── icon.png
│   ├── layout.js
│   ├── not-found.js
│   └── page.js
├── public
│   ├── icons
│   │   ├── icon-128x128.png
│   │   ├── icon-144x144.png
│   │   ├── icon-152x152.png
│   │   ├── icon-192x192.png
│   │   ├── icon-384x384.png
│   │   ├── icon-512x512.png
│   │   ├── icon-72x72.png
│   │   ├── icon-96x96.png
│   │   └── icon-maskable-512x512.png
│   ├── firebase-messaging-sw.js
│   ├── imdb.jpg
│   ├── logo.png
│   ├── manifest.json
│   ├── meta_critic.png
│   ├── pdf.worker.min.js
│   ├── rotten_tomatoes.jpg
│   └── sw.js
├── cookies.txt
├── firestore.db
├── firestore.rules
├── main.js
├── next.config.mjs
├── package-lock.json
├── package.json
├── postcss.config.js
├── structure.md
└── tailwind.config.js
```
