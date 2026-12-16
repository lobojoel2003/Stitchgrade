FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
ENV NODE_ENV=production PORT=8787 STITCHGRADE_DATA=/data
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "server.js"]
