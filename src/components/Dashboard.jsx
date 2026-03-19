import React, { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { api } from '../utils/api'
import { FaInstagram, FaCheckCircle, FaEdit, FaPause, FaPlay, FaExternalLinkAlt, FaSpinner, FaTrash, FaSun, FaMoon, FaTimes } from 'react-icons/fa'

function Dashboard() {
  const { user, logout } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const [description, setDescription] = useState('')
  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [isConnected, setIsConnected] = useState(false)
  const [instagramTokenExpired, setInstagramTokenExpired] = useState(false)
  const [isAutoPosting, setIsAutoPosting] = useState(true)
  const [scheduledTime, setScheduledTime] = useState('10:00 AM')
  const [progress, setProgress] = useState(0)
  const [isEditingCaption, setIsEditingCaption] = useState(false)
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [latestContent, setLatestContent] = useState(null)
  const [firstImageGenerated, setFirstImageGenerated] = useState(false)
  const [contentHistory, setContentHistory] = useState([])
  const [historyPage, setHistoryPage] = useState(1)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false)
  const [hasReferencePhoto, setHasReferencePhoto] = useState(false)
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [isRemovingPhoto, setIsRemovingPhoto] = useState(false)
  const [showPostPreview, setShowPostPreview] = useState(false)
  const [isPostingNow, setIsPostingNow] = useState(false)

  // Load user data on mount
  useEffect(() => {
    loadUserData()
  }, [])

  // Check Instagram OAuth callback params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const instagram = params.get('instagram')
    if (instagram === 'connected') {
      setIsConnected(true)
      window.history.replaceState({}, '', window.location.pathname)
      toast.success('Instagram connected! Scheduled posts will go to your account.')
    } else if (instagram === 'error') {
      const msg = params.get('message') || 'Connection failed'
      window.history.replaceState({}, '', window.location.pathname)
      toast.error('Instagram connect failed: ' + decodeURIComponent(msg))
    }
  }, [])

  const loadUserData = async (options = {}) => {
    const { skipLatestContent = false } = options
    try {
      setIsLoading(true)
      const descData = await api.getDescription()
      setDescription(descData.description || '')
      setFirstImageGenerated(descData.firstImageGenerated || false)
      setHasReferencePhoto(descData.hasReferencePhoto || false)

      try {
        const igStatus = await api.getInstagramStatus()
        setIsConnected(igStatus.connected === true)
        setInstagramTokenExpired(igStatus.tokenExpired === true)
      } catch (_) {
        setIsConnected(false)
        setInstagramTokenExpired(false)
      }

      try {
        const settings = await api.getSettings()
        setIsAutoPosting(settings.autoPosting !== false)
      } catch (_) {
        setIsAutoPosting(true)
      }

      if (!skipLatestContent) {
        const contentData = await api.getLatestContent()
        if (contentData.content) {
          setLatestContent(contentData.content)
          setCaption(contentData.content.caption || '')
          setHashtags(contentData.content.hashtags || '')
          if (contentData.content.image_url) {
            setProgress(100)
          }
        }
      }

      const historyData = await api.getContentHistory(1, 20)
      if (historyData.history) {
        setContentHistory(historyData.history)
        setHistoryPage(1)
        setHasMoreHistory(historyData.hasMore === true)
      }
    } catch (error) {
      console.error('Error loading user data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSaveDescription = async () => {
    try {
      await api.updateDescription(description)
      setIsEditingDescription(false)
      toast.success('Description saved successfully!')
    } catch (error) {
      toast.error('Failed to save description: ' + error.message)
    }
  }

  // Full flow in one go: prompt generation + image generation
  const handleGenerateContent = async () => {
    try {
      setIsGenerating(true)
      setProgress(0)
      const progressInterval = setInterval(() => {
        setProgress((prev) => (prev >= 90 ? 90 : prev + 10))
      }, 600)

      const result = await api.generateContent()
      clearInterval(progressInterval)
      setProgress(100)

      if (result.success) {
        setLatestContent({
          ...(result.contentId != null && { id: result.contentId }),
          prompt: result.prompt,
          caption: result.caption,
          hashtags: result.hashtags,
          image_url: result.imageUrl,
          type: result.type,
        })
        setCaption(result.caption || '')
        setHashtags(result.hashtags || '')
        setFirstImageGenerated(true)
        toast.success(result.message || 'Content generated successfully!')
        await loadUserData({ skipLatestContent: true })
      } else {
        toast.error(result.message || 'Failed to generate content')
      }
    } catch (error) {
      toast.error('Error: ' + error.message)
      setProgress(0)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSaveCaption = async () => {
    if (!latestContent?.id) {
      toast.error('No content to update. Generate content first.')
      return
    }
    try {
      await api.updateCaption(latestContent.id, caption, hashtags)
      setIsEditingCaption(false)
      toast.success('Caption saved successfully!')
    } catch (error) {
      toast.error('Failed to save caption: ' + error.message)
    }
  }

  const handleRegenerateImage = () => {
    handleGenerateContent()
  }

  const handleToggleAutoPosting = async () => {
    try {
      const next = !isAutoPosting
      await api.updateSettings({ autoPosting: next })
      setIsAutoPosting(next)
      toast.success(next ? 'Auto-posting resumed' : 'Auto-posting paused')
    } catch (error) {
      toast.error('Failed to update setting: ' + error.message)
    }
  }

  const handlePostNow = () => {
    if (!latestContent?.image_url) {
      toast.error('Generate content first — there is no image to post yet.')
      return
    }
    setShowPostPreview(true)
  }

  const loadMoreHistory = async () => {
    if (loadingMoreHistory || !hasMoreHistory) return
    try {
      setLoadingMoreHistory(true)
      const nextPage = historyPage + 1
      const data = await api.getContentHistory(nextPage, 20)
      if (data.history?.length) {
        setContentHistory((prev) => [...prev, ...data.history])
        setHistoryPage(nextPage)
        setHasMoreHistory(data.hasMore === true)
      } else {
        setHasMoreHistory(false)
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load more')
    } finally {
      setLoadingMoreHistory(false)
    }
  }

  const handleOpenInstagram = () => {
    const username = user?.username || 'fitwithanaya'
    window.open(`https://instagram.com/${username}`, '_blank')
  }

  const handleReferencePhotoChange = async (e) => {
    const file = e.target?.files?.[0]
    if (!file || !file.type.startsWith('image/')) {
      toast.error('Please select an image file (JPEG, PNG, etc.)')
      return
    }
    try {
      setIsUploadingPhoto(true)
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = reader.result
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
          resolve(base64)
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      await api.uploadReferencePhoto(base64)
      setHasReferencePhoto(true)
      toast.success('Reference photo saved! Future generated images can use your style or likeness.')
      e.target.value = ''
    } catch (err) {
      toast.error('Upload failed: ' + (err.message || 'Unknown error'))
    } finally {
      setIsUploadingPhoto(false)
    }
  }

  const handleRemoveReferencePhoto = async () => {
    if (!hasReferencePhoto) return
    if (!window.confirm('Remove your reference photo? Future generations will not use it until you upload a new one.')) return
    try {
      setIsRemovingPhoto(true)
      await api.removeReferencePhoto()
      setHasReferencePhoto(false)
      toast.success('Reference photo removed. It will not be sent to any AI model.')
    } catch (err) {
      toast.error('Failed to remove photo: ' + (err.message || 'Unknown error'))
    } finally {
      setIsRemovingPhoto(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 p-8 transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Instagram Content Automation</h1>
          <div className="flex items-center gap-4">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <FaSun className="text-lg" /> : <FaMoon className="text-lg" />}
            </button>
            <span className="text-gray-700 dark:text-gray-300">Welcome, {user?.fullName || user?.username}</span>
            <button
              onClick={logout}
              className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium shadow-sm"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Token expired nudge (Task 17) */}
        {instagramTokenExpired && isConnected && (
          <div className="mb-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 flex items-center justify-between gap-4">
            <p className="text-amber-800 dark:text-amber-200 text-sm font-medium">
              Your Instagram connection expired. Reconnect to post to Instagram again.
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  const { redirectUrl } = await api.getInstagramConnectUrl()
                  if (redirectUrl) window.location.href = redirectUrl
                  else toast.error('Instagram connect not configured.')
                } catch (e) {
                  toast.error(e.message || 'Could not start Instagram connect')
                }
              }}
              className="shrink-0 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium"
            >
              Reconnect Instagram
            </button>
          </div>
        )}

        {/* Main Content - Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Instagram Account Card */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-5">Instagram Account</h2>
              <div className="flex flex-col items-center mb-5">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-pink-400 to-purple-500 flex items-center justify-center text-white text-4xl font-bold mb-4 shadow-md">
                  {(user?.fullName?.charAt(0) || user?.username?.charAt(0) || 'U').toUpperCase()}
                </div>
                <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  @{user?.username || 'kalpit'}
                </p>
                <div className="flex items-center gap-2">
                  {isConnected ? (
                    <>
                      <FaCheckCircle className="text-green-500 text-lg" />
                      <span className="text-green-600 dark:text-green-400 font-medium">Connected</span>
                    </>
                  ) : (
                    <button
                      onClick={async () => {
                        try {
                          const { redirectUrl } = await api.getInstagramConnectUrl()
                          if (redirectUrl) window.location.href = redirectUrl
                          else toast.error('Instagram connect not configured. See INSTAGRAM_SETUP.md.')
                        } catch (e) {
                          toast.error(e.message || 'Could not start Instagram connect')
                        }
                      }}
                      className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm"
                    >
                      Connect Account
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={handleOpenInstagram}
                className="w-full bg-gradient-to-r from-pink-500 via-purple-500 to-orange-500 hover:from-pink-600 hover:via-purple-600 hover:to-orange-600 text-white font-semibold py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
              >
                <FaInstagram className="text-lg" />
                <span>Open Instagram Profile</span>
                <FaExternalLinkAlt className="text-sm" />
              </button>
            </div>

            {/* Daily Content Creation - Full flow in one go */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-5">Daily Content Creation</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">One click generates your prompt and image automatically.</p>
              <div>
                <h3 className="text-base font-semibold text-gray-700 dark:text-gray-300 mb-3">Generated Image</h3>
                <div className="bg-gradient-to-br from-pink-100 via-purple-100 to-orange-100 dark:from-gray-700 dark:via-gray-600 dark:to-gray-700 rounded-xl overflow-hidden mb-4 aspect-square flex items-center justify-center">
                  {isGenerating ? (
                    <div className="text-center p-6">
                      <FaSpinner className="animate-spin text-4xl text-purple-500 mx-auto mb-4" />
                      <p className="text-gray-700 dark:text-gray-300 text-sm font-medium">Generating content...</p>
                      <p className="text-gray-600 dark:text-gray-400 text-xs mt-1">{progress}% complete</p>
                    </div>
                  ) : latestContent?.image_url ? (
                    <img
                      src={latestContent.image_url}
                      alt="Generated content"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-6 w-full h-full flex flex-col items-center justify-center">
                      <div className="w-48 h-48 mx-auto mb-4 bg-gradient-to-br from-pink-400 to-purple-500 rounded-full flex items-center justify-center text-8xl shadow-lg">
                        🧘‍♀️
                      </div>
                      <p className="text-gray-700 dark:text-gray-300 text-sm font-medium">No image yet</p>
                      <p className="text-gray-600 dark:text-gray-400 text-xs mt-1">Click Generate content to create your image in one go</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleRegenerateImage}
                  disabled={isGenerating || !description.trim()}
                  className="w-full bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 rounded-lg transition-colors shadow-sm hover:shadow-md flex items-center justify-center gap-2"
                >
                  {isGenerating ? (
                    <>
                      <FaSpinner className="animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <span>{latestContent?.image_url ? 'Regenerate content' : 'Generate content'}</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* Influencer Description Card */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Influencer Description</h2>
            {isLoading ? (
              <div className="flex items-center justify-center h-32">
                <FaSpinner className="animate-spin text-2xl text-purple-500" />
              </div>
            ) : isEditingDescription ? (
              <div>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full h-32 p-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 resize-none placeholder-gray-400 dark:placeholder-gray-500"
                  maxLength={500}
                  placeholder="Enter your influencer description (e.g., Fitness influencer focused on home workouts and healthy vegetarian recipes...)"
                />
                <div className="flex justify-between items-center mt-3">
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    {description.length} / 500
                  </span>
                  <button
                    onClick={handleSaveDescription}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-gray-700 dark:text-gray-300 mb-4 whitespace-pre-wrap leading-relaxed">
                  {description || 'No description set. Click Edit to add your influencer description.'}
                </p>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    {description.length} / 500
                  </span>
                  <button
                    onClick={() => setIsEditingDescription(true)}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium flex items-center gap-2"
                  >
                    <FaEdit />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            )}
            </div>

            {/* Reference photo (optional): used so the LLM and image model can generate content relevant to the user */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Your reference photo</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Upload a photo so generated images can match your style or include you. The AI will analyze it and use it when creating prompts and images.
              </p>
              {hasReferencePhoto ? (
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <p className="text-green-600 dark:text-green-400 text-sm font-medium">✓ Reference photo saved</p>
                  <button
                    type="button"
                    onClick={handleRemoveReferencePhoto}
                    disabled={isRemovingPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isRemovingPhoto ? <FaSpinner className="animate-spin" /> : <FaTrash />}
                    <span>{isRemovingPhoto ? 'Removing...' : 'Remove photo'}</span>
                  </button>
                </div>
              ) : null}
              <label className="block">
                <span className="sr-only">Choose reference photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReferencePhotoChange}
                  disabled={isUploadingPhoto}
                  className="block w-full text-sm text-gray-500 dark:text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 dark:file:bg-gray-600 dark:file:text-gray-200 hover:file:bg-blue-100 dark:hover:file:bg-gray-500"
                />
              </label>
              {isUploadingPhoto && (
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <FaSpinner className="animate-spin" /> Analyzing and saving...
                </p>
              )}
            </div>

            {/* Today's Caption & Hashtags */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h3 className="text-base font-semibold text-gray-700 dark:text-gray-300 mb-4">Today's Caption & Hashtags</h3>
              {isEditingCaption ? (
                <div>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full h-24 p-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 resize-none mb-3"
                  />
                  <input
                    type="text"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    className="w-full p-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 mb-3 placeholder-gray-400 dark:placeholder-gray-500"
                    placeholder="Hashtags"
                  />
                  <button
                    onClick={handleSaveCaption}
                    className="w-full bg-blue-500 hover:bg-blue-600 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                  >
                    Save Caption
                  </button>
                </div>
              ) : (
                <div>
                  <p className="text-gray-700 dark:text-gray-300 mb-3 whitespace-pre-wrap leading-relaxed">
                    {caption || (latestContent ? '' : 'Caption will appear here after you generate content.')}
                  </p>
                  <p className="text-blue-600 dark:text-blue-400 mb-4 font-medium">
                    {hashtags || (latestContent ? '' : 'Hashtags will appear here.')}
                  </p>
                  <button
                    onClick={() => setIsEditingCaption(true)}
                    className="w-full bg-blue-500 hover:bg-blue-600 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                  >
                    Edit Caption
                  </button>
                </div>
              )}
            </div>

            {/* Scheduled Post */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <h3 className="text-base font-semibold text-gray-700 dark:text-gray-300 mb-4">Scheduled Post</h3>
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 mb-4 border border-gray-100 dark:border-gray-600">
                <p className="text-gray-700 dark:text-gray-300 mb-2">
                  <span className="font-semibold">Post Scheduled for:</span> {scheduledTime}
                </p>
                <p className="text-green-600 dark:text-green-400 font-medium">
                  Ready to auto-post to Instagram!
                </p>
              </div>
              <div className="space-y-2">
                <button
                  onClick={handleToggleAutoPosting}
                  className={`w-full font-semibold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 ${
                    isAutoPosting
                      ? 'bg-pink-500 hover:bg-pink-600 text-white'
                      : 'bg-green-500 hover:bg-green-600 text-white'
                  }`}
                >
                  {isAutoPosting ? (
                    <>
                      <FaPause />
                      <span>Pause Auto-Posting</span>
                    </>
                  ) : (
                    <>
                      <FaPlay />
                      <span>Resume Auto-Posting</span>
                    </>
                  )}
                </button>
                <button
                  onClick={handlePostNow}
                  className="w-full bg-gray-500 hover:bg-gray-600 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                >
                  Post Now
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar - Bottom */}
        <div className="mt-8 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
              AI Content Creation in Progress...
            </span>
            <span className="text-sm text-gray-500 dark:text-gray-400">{progress}%</span>
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
            <div
              className="bg-gradient-to-r from-pink-500 via-purple-500 to-orange-500 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>

        {/* Content History */}
        <div className="mt-8 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Content History</h2>
          {contentHistory.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-sm">No content generated yet. Save your influencer description and click Generate content to see history here.</p>
          ) : (
            <div className="space-y-4">
              {contentHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row gap-4 p-4 border border-gray-100 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-50/80 dark:hover:bg-gray-700/70"
                >
                  {item.image_url && (
                    <div className="flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden bg-gray-200 dark:bg-gray-600">
                      <img src={item.image_url} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mb-1">
                      <span className="font-medium text-gray-900 dark:text-white">{item.date}</span>
                      <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 text-xs font-medium">{item.type || 'preview'}</span>
                      {item.status && <span className="text-gray-500 dark:text-gray-400">{item.status}</span>}
                    </div>
                    {item.prompt && (
                      <p className="text-gray-700 dark:text-gray-300 text-sm line-clamp-2">{item.prompt}</p>
                    )}
                  </div>
                </div>
              ))}
              {hasMoreHistory && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={loadMoreHistory}
                    disabled={loadingMoreHistory}
                    className="w-full py-2.5 px-4 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-700/50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loadingMoreHistory ? <FaSpinner className="animate-spin" /> : null}
                    {loadingMoreHistory ? 'Loading...' : 'Load more'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Post preview modal — same image & caption/hashtags as stored / shown on dashboard */}
      {showPostPreview && latestContent?.image_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-preview-title"
          onClick={() => setShowPostPreview(false)}
        >
          <div
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between gap-2 px-5 py-4 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-t-2xl">
              <h2 id="post-preview-title" className="text-lg font-semibold text-gray-900 dark:text-white">
                This is what will be posted
              </h2>
              <button
                type="button"
                onClick={() => setShowPostPreview(false)}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 dark:text-gray-400"
                aria-label="Close"
              >
                <FaTimes className="text-xl" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-600 bg-gray-100 dark:bg-gray-900">
                <img
                  src={latestContent.image_url}
                  alt="Post preview"
                  className="w-full max-h-[50vh] object-contain"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  Caption
                </p>
                <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap text-sm leading-relaxed">
                  {(caption || latestContent.caption || '').trim() || '(No caption)'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  Hashtags
                </p>
                <p className="text-blue-600 dark:text-blue-400 font-medium text-sm">
                  {(hashtags || latestContent.hashtags || '').trim() || '(No hashtags)'}
                </p>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Save caption changes with &quot;Save Caption&quot; before posting so Instagram gets the latest text.
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={!isConnected || isPostingNow}
                  onClick={async () => {
                    if (!isConnected) {
                      toast.error('Connect Instagram first to post.')
                      return
                    }
                    try {
                      setIsPostingNow(true)
                      const result = await api.postNow()
                      setShowPostPreview(false)
                      toast.success(result.message || 'Posted to Instagram!')
                      await loadUserData()
                    } catch (err) {
                      toast.error(err.message || 'Failed to post')
                    } finally {
                      setIsPostingNow(false)
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-pink-500 hover:bg-pink-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  {isPostingNow ? <FaSpinner className="animate-spin" /> : null}
                  {isPostingNow ? 'Posting…' : 'Post to Instagram now'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPostPreview(false)}
                  className="w-full py-3 rounded-xl bg-gray-800 dark:bg-gray-600 hover:bg-gray-700 dark:hover:bg-gray-500 text-white font-semibold transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard

