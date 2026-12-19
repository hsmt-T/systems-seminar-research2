package grpc

import (
	"context"
	"crypto/rsa"
	"strconv"
	"strings"

	"github.com/golang-jwt/jwt/v5"
	pb "github.com/hsmt-T/systems-seminar-research2/product-service/gen/product/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type productCreatorKey struct{}

func AuthenticateCreateProduct(publicKey *rsa.PublicKey) grpc.UnaryServerInterceptor {
	parser := jwt.NewParser(
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithIssuer("hono-ec-api"),
		jwt.WithAudience("ec-api"),
		jwt.WithExpirationRequired(),
	)
	unauthenticated := status.Error(codes.Unauthenticated, "認証が必要です")

	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		if info.FullMethod != pb.ProductService_CreateProduct_FullMethodName {
			return handler(ctx, req)
		}

		values := metadata.ValueFromIncomingContext(ctx, "authorization")
		if len(values) != 1 {
			return nil, unauthenticated
		}
		parts := strings.Fields(values[0])
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return nil, unauthenticated
		}

		var claims jwt.RegisteredClaims
		_, err := parser.ParseWithClaims(parts[1], &claims, func(*jwt.Token) (any, error) {
			return publicKey, nil
		})
		if err != nil {
			return nil, unauthenticated
		}
		userID, err := strconv.ParseInt(claims.Subject, 10, 32)
		if err != nil || userID < 1 || strconv.FormatInt(userID, 10) != claims.Subject {
			return nil, unauthenticated
		}

		return handler(context.WithValue(ctx, productCreatorKey{}, userID), req)
	}
}
