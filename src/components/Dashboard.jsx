import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../utils/api'
import { FaInstagram, FaCheckCircle, FaEdit, FaPause, FaPlay, FaExternalLinkAlt, FaSpinner } from 'react-icons/fa'

function Dashboard() {
  const { user, logout } = useAuth()
  const [description, setDescription] = useState('')
  const [baseImageDescription, setBaseImageDescription] = useState('')
  const [baseImage, setBaseImage] = useState(null)
  const [baseImagePreview, setBaseImagePreview] = useState(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [caption, setCaption] = useState('☀️ Morning zen!! Starting the day with some peaceful rooftop yoga. Breathe in positivity! 🧘‍♀️')
  const [hashtags, setHashtags] = useState('#SunriseYoga #MindfulMorning #FitnessJourney')
  const [isConnected, setIsConnected] = useState(true)
  const [isAutoPosting, setIsAutoPosting] = useState(true)
  const [scheduledTime, setScheduledTime] = useState('10:00 AM')
  const [progress, setProgress] = useState(0)
  const [isEditingCaption, setIsEditingCaption] = useState(false)
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const [isEditingBaseImage, setIsEditingBaseImage] = useState(false)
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
      setBaseImageDescription(descData.baseImageDescription || '')
      if (descData.baseImage) {
        setBaseImage(descData.baseImage)
        setBaseImagePreview(`data:image/jpeg;base64,${descData.baseImage}`)
      }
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

  const handleSaveBaseImageDescription = async () => {
    try {
      await api.updateBaseImageDescription(baseImageDescription)
      setIsEditingBaseImage(false)
      alert('Base image description saved successfully!')
    } catch (error) {
      alert('Failed to save base image description: ' + error.message)
    }
  }

  // Helper function to compress/resize image
  const compressImage = (file, maxWidth = 800, maxHeight = 800, quality = 0.7) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const img = new Image()
        img.onload = () => {
          const canvas = document.createElement('canvas')
          let width = img.width
          let height = img.height

          // Calculate new dimensions
          if (width > height) {
            if (width > maxWidth) {
              height = (height * maxWidth) / width
              width = maxWidth
            }
          } else {
            if (height > maxHeight) {
              width = (width * maxHeight) / height
              height = maxHeight
            }
          }

          canvas.width = width
          canvas.height = height

          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0, width, height)

          // Convert to base64 with compression
          canvas.toBlob(
            (blob) => {
              const reader = new FileReader()
              reader.onload = () => {
                const result = reader.result
                // Log size for debugging
                const sizeMB = (result.length / 1024 / 1024).toFixed(2)
                console.log(`[Image Compression] Original: ${(file.size / 1024 / 1024).toFixed(2)}MB, Compressed: ${sizeMB}MB`)
                resolve(result)
              }
              reader.onerror = reject
              reader.readAsDataURL(blob)
            },
            'image/jpeg',
            quality
          )
        }
        img.onerror = reject
        img.src = e.target.result
      }
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }

  const handleImageUpload = async (event) => {
    const file = event.target.files[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file')
      return
    }

    // Validate file size (max 20MB before compression)
    if (file.size > 20 * 1024 * 1024) {
      alert('Image size must be less than 20MB')
      return
    }

    try {
      setIsUploadingImage(true)
      
      // Clear old description when uploading new image
      setBaseImageDescription('')
      
      // Compress and resize image before converting to base64 (more aggressive compression)
      const compressedBase64 = await compressImage(file, 800, 800, 0.7)
      
      // Check final size
      const base64Size = compressedBase64.length
      const sizeMB = (base64Size / 1024 / 1024).toFixed(2)
      console.log(`[Upload] Final base64 size: ${sizeMB}MB`)
      
      if (base64Size > 50 * 1024 * 1024) {
        alert(`Image is still too large after compression (${sizeMB}MB). Please try a smaller image.`)
        setIsUploadingImage(false)
        return
      }
      
      setBaseImagePreview(compressedBase64)
      
      // Upload to server with auto-description generation (always regenerate description for new image)
      console.log('[Frontend] Uploading NEW image to server...');
      console.log('[Frontend] Image preview (first 100 chars):', compressedBase64.substring(0, 100));
      
      const result = await api.uploadBaseImage(compressedBase64, true)
      
      if (result.success) {
        // Clear old image and set new one
        const newBase64Data = compressedBase64.split(',')[1]; // Store without data URL prefix
        setBaseImage(newBase64Data);
        console.log('[Frontend] ✅ New image saved locally');
        console.log('[Frontend] New image preview (first 100 chars):', newBase64Data.substring(0, 100));
        
        // Always update description if provided, even if empty (to clear old one)
        if (result.description && result.description.trim()) {
          setBaseImageDescription(result.description)
          alert('Base image uploaded successfully! New image will be used for all future generations.')
        } else {
          // If description generation failed, clear it
          setBaseImageDescription('')
          alert('Base image uploaded successfully! New image will be used for all future generations.')
        }
      }
    } catch (error) {
      alert('Failed to upload image: ' + error.message)
      setBaseImagePreview(null)
      setBaseImageDescription('') // Clear description on error
    } finally {
      setIsUploadingImage(false)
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

            {/* Base Image Upload Card */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Base Image</h2>
              <p className="text-sm text-gray-500 mb-4">Upload an image of the person who should appear in all generated images. The system will automatically analyze and use it for image generation.</p>
            
            {isLoading ? (
              <div className="flex items-center justify-center h-32">
                <FaSpinner className="animate-spin text-2xl text-purple-500" />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Image Upload Section */}
                <div>
                  {baseImagePreview ? (
                    <div className="mb-4">
                      <div className="relative w-full aspect-square max-w-xs mx-auto mb-3 rounded-lg overflow-hidden border-2 border-gray-200">
                        <img
                          src={baseImagePreview}
                          alt="Base image preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <button
                        onClick={() => {
                          setBaseImagePreview(null)
                          setBaseImage(null)
                        }}
                        className="w-full px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium"
                      >
                        Remove Image
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        {isUploadingImage ? (
                          <>
                            <FaSpinner className="animate-spin text-3xl text-purple-500 mb-2" />
                            <p className="text-sm text-gray-500">Uploading and analyzing image...</p>
                          </>
                        ) : (
                          <>
                            <svg className="w-10 h-10 mb-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                            <p className="mb-2 text-sm text-gray-500">
                              <span className="font-semibold">Click to upload</span> or drag and drop
                            </p>
                            <p className="text-xs text-gray-500">PNG, JPG, GIF up to 10MB</p>
                          </>
                        )}
                      </div>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={isUploadingImage}
                      />
                    </label>
                  )}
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

