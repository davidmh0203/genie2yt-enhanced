import { normalizeGenieUrl } from './playlistInput';

export async function fetchGenieHtml(input: string): Promise<string> {
  const normalized=normalizeGenieUrl(input);
  if(!normalized) throw new Error('지니뮤직 링크를 확인해주세요.');
  let url: string = normalized;
  for(let redirects=0;redirects<=3;redirects++) {
    const response=await fetch(url,{redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}});
    if([301,302,303,307,308].includes(response.status)) {
      const location=response.headers.get('Location');
      const next: string | null=location ? normalizeGenieUrl(new URL(location,url).toString()) : null;
      if(!next) throw new Error('지니뮤직 외부로 이동하는 링크는 불러올 수 없어요.');
      url=next; continue;
    }
    if(!response.ok) throw new Error('지니뮤직에서 목록을 가져오지 못했어요. 공개 링크인지 확인해주세요.');
    return response.text();
  }
  throw new Error('링크가 너무 여러 번 이동해요. 지니뮤직의 최종 주소를 복사해주세요.');
}

