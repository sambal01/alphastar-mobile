Pod::Spec.new do |s|
  s.name = 'AlphastarPinCrypto'
  s.version = '1.0.0'
  s.summary = 'Native background PIN derivation for Alphastar'
  s.description = s.summary
  s.license = { :type => 'Proprietary' }
  s.author = 'Alphastar'
  s.homepage = 'https://alphastar-mobile.onrender.com'
  s.source = { :git => 'https://github.com/sambal01/alphastar-mobile.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
