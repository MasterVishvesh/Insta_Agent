import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../utils/api'
import { FaInstagram, FaCheckCircle, FaEdit, FaPause, FaPlay, FaExternalLinkAlt, FaSpinner } from 'react-icons/fa'

function Dashboard() {
  const { user, logout } = useAuth()
  const [description, setDescription] = useState('')
  const [caption, setCaption] = useState('☀️ Morning zen!! Starting the day with some peaceful rooftop yoga. Breathe in positivity! 🧘‍♀️')
  const [hashtags, setHashtags] = useState('#SunriseYoga #MindfulMorning #FitnessJourney')
  const [isConnected, setIsConnected] = useState(true)
  const [isAutoPosting, setIsAutoPosting] = useState(true)
  const [scheduledTime, setScheduledTime] = useState('10:00 AM')
  const [progress, setProgress] = useState(0)
  const [isEditingCaption, setIsEditingCaption] = useState(false)
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [latestContent, setLatestContent] = useState(null)
  const [firstImageGenerated, setFirstImageGenerated] = useState(false)

  // Load user data on mount
  useEffect(() => {
    loadUserData()
  }, [])

  const loadUserData = async () => {
    try {
      setIsLoading(true)
      const descData = await api.getDescription()
      setDescription(descData.description || '')
      setFirstImageGenerated(descData.firstImageGenerated || false)

      // Load latest content
      const contentData = await api.getLatestContent()
      if (contentData.content) {
        setLatestContent(contentData.content)
        if (contentData.content.image_url) {
          setProgress(100)
        }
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
      alert('Description saved successfully!')
      // Auto-generate preview image on first save
      if (!firstImageGenerated && description.trim()) {
        handleGenerateContent()
      }
    } catch (error) {
      alert('Failed to save description: ' + error.message)
    }
  }


  const handleGenerateContent = async () => {
    try {
      setIsGenerating(true)
      setProgress(0)
      
      // Simulate progress
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval)
            return 90
          }
          return prev + 10
        })
      }, 500)

      const result = await api.generateContent()
      
      clearInterval(progressInterval)
      setProgress(100)

      if (result.success) {
        setLatestContent({
          prompt: result.prompt,
          image_url: result.imageUrl,
          type: result.type,
        })
        setFirstImageGenerated(true)
        alert(result.message || 'Content generated successfully!')
        await loadUserData()
      } else {
        alert(result.message || 'Failed to generate content')
      }
    } catch (error) {
      alert('Error generating content: ' + error.message)
      setProgress(0)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSaveCaption = () => {
    setIsEditingCaption(false)
    // Here you would save to backend
    alert('Caption saved successfully!')
  }

  const handleRegenerateImage = () => {
    handleGenerateContent()
  }

  const handleToggleAutoPosting = () => {
    setIsAutoPosting(!isAutoPosting)
    alert(isAutoPosting ? 'Auto-posting paused' : 'Auto-posting resumed')
  }

  const handlePostNow = () => {
    alert('Posting to Instagram now...')
  }

  const handleOpenInstagram = () => {
    const username = user?.username || 'fitwithanaya'
    window.open(`https://instagram.com/${username}`, '_blank')
  }

  return (
    <div className="min-h-screen bg-white p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Instagram Content Automation</h1>
          <div className="flex items-center gap-4">
            <span className="text-gray-700">Welcome, {user?.fullName || user?.username}</span>
            <button
              onClick={logout}
              className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium shadow-sm"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Main Content - Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Instagram Account Card */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-5">Instagram Account</h2>
              <div className="flex flex-col items-center mb-5">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-pink-400 to-purple-500 flex items-center justify-center text-white text-4xl font-bold mb-4 shadow-md">
                  {(user?.fullName?.charAt(0) || user?.username?.charAt(0) || 'U').toUpperCase()}
                </div>
                <p className="text-lg font-semibold text-gray-900 mb-2">
                  @{user?.username || 'kalpit'}
                </p>
                <div className="flex items-center gap-2">
                  {isConnected ? (
                    <>
                      <FaCheckCircle className="text-green-500 text-lg" />
                      <span className="text-green-600 font-medium">Connected</span>
                    </>
                  ) : (
                    <button
                      onClick={() => setIsConnected(true)}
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

            {/* Daily Content Creation - Image Preview */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-5">Daily Content Creation</h2>
              <div>
                <h3 className="text-base font-semibold text-gray-700 mb-3">Generated Image Preview</h3>
                <div className="bg-gradient-to-br from-pink-100 via-purple-100 to-orange-100 rounded-xl overflow-hidden mb-4 aspect-square flex items-center justify-center">
                  {isGenerating ? (
                    <div className="text-center p-6">
                      <FaSpinner className="animate-spin text-4xl text-purple-500 mx-auto mb-4" />
                      <p className="text-gray-700 text-sm font-medium">Generating image...</p>
                      <p className="text-gray-600 text-xs mt-1">{progress}% complete</p>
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
                      <p className="text-gray-700 text-sm font-medium">No image generated yet</p>
                      <p className="text-gray-600 text-xs mt-1">Save your description to generate</p>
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
                    <span>Regenerate Image</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* Influencer Description Card */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Influencer Description</h2>
            {isLoading ? (
              <div className="flex items-center justify-center h-32">
                <FaSpinner className="animate-spin text-2xl text-purple-500" />
              </div>
            ) : isEditingDescription ? (
              <div>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full h-32 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white text-gray-900 resize-none"
                  maxLength={500}
                  placeholder="Enter your influencer description (e.g., Fitness influencer focused on home workouts and healthy vegetarian recipes...)"
                />
                <div className="flex justify-between items-center mt-3">
                  <span className="text-sm text-gray-500">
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
                <p className="text-gray-700 mb-4 whitespace-pre-wrap leading-relaxed">
                  {description || 'No description set. Click Edit to add your influencer description.'}
                </p>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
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

            {/* Today's Caption & Hashtags */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h3 className="text-base font-semibold text-gray-700 mb-4">Today's Caption & Hashtags</h3>
              {isEditingCaption ? (
                <div>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full h-24 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white text-gray-900 resize-none mb-3"
                  />
                  <input
                    type="text"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white text-gray-900 mb-3"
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
                  <p className="text-gray-700 mb-3 whitespace-pre-wrap leading-relaxed">{caption}</p>
                  <p className="text-blue-600 mb-4 font-medium">{hashtags}</p>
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
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h3 className="text-base font-semibold text-gray-700 mb-4">Scheduled Post</h3>
              <div className="bg-gray-50 rounded-lg p-4 mb-4 border border-gray-100">
                <p className="text-gray-700 mb-2">
                  <span className="font-semibold">Post Scheduled for:</span> {scheduledTime}
                </p>
                <p className="text-green-600 font-medium">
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
        <div className="mt-8 bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-medium text-gray-700">
              AI Content Creation in Progress...
            </span>
            <span className="text-sm text-gray-500">{progress}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-gradient-to-r from-pink-500 via-purple-500 to-orange-500 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard

