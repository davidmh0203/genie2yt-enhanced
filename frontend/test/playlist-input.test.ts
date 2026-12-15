import { normalizeGenieUrl, getYouTubeVideoId } from '../src/lib/playlistInput';
test.each(['https://www.genie.co.kr/playlist','https://genie.co.kr/a',' http://www.genie.co.kr/a#section '])('지니 링크 정규화: %s',url=>expect(normalizeGenieUrl(url)).toMatch(/^https:\/\/(www\.)?genie.co.kr\//));
test.each(['https://genie.co.kr.evil.test/a','https://evil.test/?genie.co.kr','https://user:pass@genie.co.kr/a','javascript:genie.co.kr','https://genie.co.kr:3000/a',''])('잘못된 출처 거부: %s',url=>expect(normalizeGenieUrl(url)).toBeNull());
test.each(['https://youtu.be/abcdefghijk','https://www.youtube.com/watch?v=abcdefghijk&list=abc','https://music.youtube.com/watch?v=abcdefghijk','https://youtube.com/shorts/abcdefghijk'])('영상 ID 추출: %s',url=>expect(getYouTubeVideoId(url)).toBe('abcdefghijk'));
test.each(['https://youtube.com.evil.test/watch?v=abcdefghijk','https://youtu.be/short','javascript:alert(1)','https://youtube.com/playlist?list=abc'])('영상이 아닌 링크 거부: %s',url=>expect(getYouTubeVideoId(url)).toBeNull());

