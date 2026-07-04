import requests

url = "https://app.nocodb.com/api/v3/data/pul5fm2ectti7vp/mswxlc72un9axw7/records?pageSize=25&viewId=vwv3x373fdrv9wgc"

headers = {"xc-token": "CREATE_YOUR_API_TOKEN_FROM https://app.nocodb.com/account/tokens"}

response = requests.get(url, headers=headers)

print(response.text)