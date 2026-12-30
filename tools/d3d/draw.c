// draw.exe dir from to : builds dir/i.vs + dir/i.fs with ANGLE on Direct3D 11, as Chrome on Windows does, and draws with each. See dump.mjs.
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
typedef void *P; typedef unsigned U; typedef int I;
#define G(r,n,a) typedef r (WINAPI *T##n) a; static T##n n;
#define L(n) n=(T##n)(void*)GetProcAddress(gl,#n); if(!n){printf("no %s\n",#n);return 2;}
G(P,eglGetProcAddress,(const char*)) G(I,eglInitialize,(P,I*,I*)) G(I,eglChooseConfig,(P,const I*,P*,I,I*)) G(P,eglCreateContext,(P,P,P,const I*)) G(I,eglMakeCurrent,(P,P,P,P)) G(P,eglCreatePbufferSurface,(P,P,const I*)) G(I,eglGetError,(void)) G(I,eglBindAPI,(U))
typedef P (WINAPI *TGPD)(U,P,const I*);
G(const char*,glGetString,(U)) G(U,glCreateShader,(U)) G(void,glShaderSource,(U,I,const char**,const I*)) G(void,glCompileShader,(U)) G(void,glGetShaderiv,(U,U,I*)) G(void,glGetShaderInfoLog,(U,I,I*,char*)) G(U,glCreateProgram,(void)) G(void,glAttachShader,(U,U)) G(void,glLinkProgram,(U)) G(void,glGetProgramiv,(U,U,I*)) G(void,glGetProgramInfoLog,(U,I,I*,char*)) G(void,glUseProgram,(U)) G(void,glDrawArrays,(U,I,I)) G(U,glGetError,(void)) G(void,glGenVertexArrays,(I,U*)) G(void,glBindVertexArray,(U)) G(void,glDeleteProgram,(U)) G(void,glDeleteShader,(U)) G(void,glViewport,(I,I,I,I)) G(void,glFinish,(void))
G(void,glGetActiveUniform,(U,U,I,I*,I*,U*,char*)) G(I,glGetUniformLocation,(U,const char*)) G(void,glUniform1i,(I,I)) G(void,glBindAttribLocation,(U,U,const char*))
static char*rd(const char*f){FILE*h=fopen(f,"rb");if(!h)return 0;fseek(h,0,2);long n=ftell(h);rewind(h);char*b=malloc(n+1);fread(b,1,n,h);b[n]=0;fclose(h);return b;}
static char lg[200000];
int main(int c,char**v){HMODULE eg=LoadLibraryA("libEGL.dll"),gl=eg;if(!eg){printf("no egl %lu\n",GetLastError());return 2;}
L(eglGetProcAddress)L(eglInitialize)L(eglChooseConfig)L(eglCreateContext)L(eglMakeCurrent)L(eglCreatePbufferSurface)L(eglGetError)L(eglBindAPI)
TGPD gpd=(TGPD)eglGetProcAddress("eglGetPlatformDisplayEXT");I at[]={0x3203,0x3208,0x3038};P d=gpd(0x3202,0,at);I a,b;if(!eglInitialize(d,&a,&b)){printf("init fail %x\n",eglGetError());return 3;}
I ca[]={0x3040,0x40,0x3033,1,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038};P cf;I n;eglChooseConfig(d,ca,&cf,1,&n);I pa[]={0x3057,16,0x3056,16,0x3038};P s=eglCreatePbufferSurface(d,cf,pa);I cx[]={0x3098,3,0x3038};P x=eglCreateContext(d,cf,0,cx);if(!eglMakeCurrent(d,s,s,x)){printf("cur fail %x\n",eglGetError());return 4;}
gl=LoadLibraryA("libGLESv2.dll");
L(glGetString)L(glCreateShader)L(glShaderSource)L(glCompileShader)L(glGetShaderiv)L(glGetShaderInfoLog)L(glCreateProgram)L(glAttachShader)L(glLinkProgram)L(glGetProgramiv)L(glGetProgramInfoLog)L(glUseProgram)L(glDrawArrays)L(glGetError)L(glGenVertexArrays)L(glBindVertexArray)L(glDeleteProgram)L(glDeleteShader)L(glViewport)L(glFinish)L(glGetActiveUniform)L(glGetUniformLocation)L(glUniform1i)
printf("%s\n",glGetString(0x1F01));fflush(stdout);U va;glGenVertexArrays(1,&va);glBindVertexArray(va);glViewport(0,0,16,16);
int from=atoi(v[2]),to=atoi(v[3]),bad=0;for(int i=from;i<to;i++){char f[300];U p=glCreateProgram();int ok=1;for(int k=0;k<2;k++){sprintf(f,"%s/%d.%s",v[1],i,k?"fs":"vs");char*t=rd(f);if(!t)return 5;U h=glCreateShader(k?0x8B30:0x8B31);glShaderSource(h,1,(const char**)&t,0);glCompileShader(h);I q;glGetShaderiv(h,0x8B81,&q);if(!q){glGetShaderInfoLog(h,sizeof lg,0,lg);printf("%d %s COMPILE %.600s\n",i,k?"fs":"vs",lg);ok=0;}glAttachShader(p,h);glDeleteShader(h);free(t);}
DWORD t0=GetTickCount();glLinkProgram(p);I q;glGetProgramiv(p,0x8B82,&q);if(!q&&ok){glGetProgramInfoLog(p,sizeof lg,0,lg);printf("%d LINK %.1500s\n",i,lg);ok=0;}
if(ok){glUseProgram(p);I m;glGetProgramiv(p,0x8B86,&m);int unit=0;for(int j=0;j<m;j++){I z;U ty;char nm[256];glGetActiveUniform(p,j,256,0,&z,&ty,nm);if((ty>=0x8B5E&&ty<=0x8B62)||(ty>=0x8DC1&&ty<=0x8DD7))for(int e=0;e<z;e++){char q2[300];char*br=strchr(nm,'[');if(br)*br=0;if(z>1)sprintf(q2,"%s[%d]",nm,e);else strcpy(q2,nm);glUniform1i(glGetUniformLocation(p,q2),unit++);}}
while(glGetError());glDrawArrays(4,0,3);glFinish();U e=glGetError();if(e){printf("%d DRAW error %x\n",i,e);ok=0;}}
if(!ok)bad++;else printf("%d ok %lu ms\n",i,GetTickCount()-t0);glUseProgram(0);glDeleteProgram(p);fflush(stdout);}
printf("DONE bad=%d\n",bad);return bad?1:0;}
