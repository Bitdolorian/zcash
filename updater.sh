#!/bin/bash

directory_name="zcash"
version=$(uname -m)
directory=$(printf "%q\n" "$(pwd)" | sed 's/\/\<'$directory_name'\>//g')
working_directory="$directory/$directory_name"
temp_directory="$directory/tmp-zakura-483"
release_base="https://github.com/zakura-core/zakura/releases"

while test "$#" -gt 0; do
  case "$1" in
    -n|--name) shift; export directory_name="$1" ;;
    -d|--directory) shift; [ -d "$1" ] && directory="${1%/}" ;;
    -s|--skip) export no_input=1 ;;
  esac
  shift
done

print () {
  no_color='\033[0m'
  [ "$2" = "green" ] && color='\033[1;32m'
  [ "$2" = "yellow" ] && color='\033[1;33m'
  [ "$2" = "red" ] && color='\033[1;31m'
  echo -e "${color}$1${no_color}"
}

# Get latest version from GitHub API
json=$(wget -qO - "$release_base/latest")
tag=$(echo "$json" | grep -oP '"tag_name":\s*"\K[^"]+')
[ -z "$tag" ] && { print "Failed to get latest version" red; exit 1; }
print "Latest: $tag" green

# Determine asset name
if [ "$version" = 'x86_64' ]; then
  asset="zakura-${tag}-x86_64-linux.tar.gz"
elif [ "$version" = 'aarch64' ]; then
  asset="zakura-${tag}-aarch64-linux.tar.gz"
else
  print "Unsupported arch: $version" red; exit 1
fi

print "Downloading: $asset" yellow
mkdir -p "$temp_directory"
wget -q -P "$temp_directory" "$release_base/download/$tag/$asset"

if [ ! -f "$temp_directory/$asset" ]; then
  print "Download failed" red
  rm -rf "$temp_directory"
  exit 1
fi

# Stop if running
if pgrep zakurad; then
  print "Stopping zakurad..." yellow
  "$working_directory"/bin/zakurad stop 2>/dev/null
  sleep 5
fi

# Extract and replace binary
print "Installing to $working_directory/bin/" yellow
tar -xzf "$temp_directory/$asset" -C "$working_directory/bin/"

# Cleanup
rm -rf "$temp_directory"
print "Done: $tag installed" green   
